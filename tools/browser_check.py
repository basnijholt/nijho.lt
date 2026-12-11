# /// script
# requires-python = ">=3.12"
# dependencies = ["axe-playwright-python==0.1.8", "playwright==1.63.0"]
# ///
"""Check a build of the site in Chromium: behaviour, accessibility, page weight and rendering without JavaScript.

    uv run tools/browser_check.py [BUILD_DIR] [--screenshots OUT_DIR [--no-checks]]

Without BUILD_DIR it builds the working tree with $HUGO_BIN first. $CHROMIUM overrides the Chromium binary; empty
means Playwright's own (.github/workflows/check.yml installs it). Analytics requests are blocked, so checks count no
visits. Every check runs, and the script exits non-zero when any of them fails. --screenshots also writes the review
screenshot set (key pages, light and dark, 1440 and 390 px wide) to OUT_DIR; with --no-checks it only does that.
The checks run in parallel, each in its own Chromium.
"""

import argparse
import functools
import gzip
import http.server
import os
import re
import subprocess
import sys
import tempfile
import threading
import xml.etree.ElementTree as ET
from collections.abc import Callable, Iterable, Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import quote, urlsplit

from axe_playwright_python.sync_playwright import Axe
from playwright.sync_api import Browser, Page, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
CHROMIUM = os.environ.get("CHROMIUM", "/run/current-system/sw/bin/chromium") or None
POST = "/post/self-hosting-ai-is-not-cheaper/"
TLDR_POST = "/post/nix-and-ai/"
LINKED_TLDR_POST = "/post/mindroom/"
MOBILE = {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True}
# A long post without charts, diagrams, GIFs or videos, for the page-weight budget.
PLAIN_POST = "/post/agentic-coding/"
# Site configuration and the comments, not the theme; the budget leaves them out.
ANALYTICS = re.compile(r"googletagmanager\.com|google-analytics\.com|plausible\.nijho\.lt")
UNBUDGETED = ("giscus.app",)
KEY_PAGES = [
    "/",
    POST,
    TLDR_POST,
    LINKED_TLDR_POST,
    "/post/",
    "/project/",
    "/publication/",
    "/publication/quasi_majoranas/",
    "/tags/",
    "/tag/ai/",
    "/authors/admin/",
    "/404.html",
]
SCREENSHOTS = {
    "home": "/",
    "blog": "/post/",
    "post": POST,
    "project": "/project/agent-cli/",
    "publication": "/publication/majorana-fusion/",
    "author": "/authors/admin/",
    "tag": "/tag/nixos/",
    "404": "/404.html",
    "search": "/?q=zfs",
}
DARK_BACKGROUND = "rgb(20, 20, 19)"
VISIBLE_CARDS = "[...document.querySelectorAll('#projects article.proj')].filter(c => c.getClientRects().length)"

CHECKS: list[tuple[Callable[..., None], tuple]] = []


def check(function: Callable[..., None] | None = None, *, cases: Iterable[tuple] = ((),)) -> Callable[..., None]:
    """Register a check once per case, a tuple of arguments after (browser, base). Each case runs on its own, so a
    slow check split into cases finishes sooner."""

    def register(function: Callable[..., None]) -> Callable[..., None]:
        CHECKS.extend((function, case) for case in cases)
        return function

    return register(function) if function else register


def build(out: Path) -> Path:
    """Build the working tree for production into out; a fresh resource cache keeps image names as CI has them."""
    with tempfile.TemporaryDirectory(prefix="hugo-resources-") as resources:
        env = os.environ | {"HUGO_ENVIRONMENT": "production", "HUGO_RESOURCEDIR": resources}
        hugo = os.environ.get("HUGO_BIN", "hugo")
        subprocess.run([hugo, "--gc", "--minify", "-s", str(ROOT), "-d", str(out)], env=env, check=True)
    return out


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    # The parallel checks open many connections at once; with the default queue of 5 some wait a second to retry.
    request_queue_size = 128


def serve(root: Path) -> str:
    """Serve root on a free local port in a background thread and return its base URL."""
    handler = functools.partial(QuietHandler, directory=str(root))
    server = Server(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_port}"


@contextmanager
def page(browser: Browser, base: str, path: str = "/", on: dict | None = None, **options) -> Iterator[Page]:
    """Open path in a fresh browser context (1440 px wide unless options say otherwise) and close it afterwards.
    on maps page events to handlers, attached before the page loads."""
    options.setdefault("viewport", {"width": 1440, "height": 900})
    context = browser.new_context(base_url=base, **options)
    context.route(ANALYTICS, lambda route: route.abort())
    try:
        new = context.new_page()
        for event, handler in (on or {}).items():
            new.on(event, handler)
        new.goto(path, wait_until="networkidle")
        yield new
    finally:
        context.close()


def settle(p: Page) -> None:
    """Wait until a smooth scroll has stopped: the scroll position is the same in three readings 150 ms apart."""
    readings = []
    while len(readings) < 3 or len(set(readings[-3:])) > 1:
        p.wait_for_timeout(150)
        readings.append(p.evaluate("scrollY"))
        if len(readings) > 60:
            raise AssertionError("the page kept scrolling for 9 s")


def contrast(a: str, b: str) -> float:
    """The WCAG contrast ratio of two rgb(...) colors."""

    def luminance(color: str) -> float:
        channels = [int(x) / 255 for x in re.findall(r"\d+", color)[:3]]
        r, g, b = (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b

    high, low = sorted((luminance(a), luminance(b)), reverse=True)
    return (high + 0.05) / (low + 0.05)


@check
def theme_choice_survives_navigation(browser, base):
    with page(browser, base, color_scheme="light") as p:
        p.click('button[popovertarget="theme-menu"]')
        p.click('[data-theme-choice="dark"]')
        p.goto("/post/", wait_until="networkidle")
        assert p.evaluate("document.documentElement.dataset.theme") == "dark"
        assert p.evaluate("getComputedStyle(document.body).backgroundColor") == DARK_BACKGROUND


@check
def slash_opens_search_and_finds_a_post(browser, base):
    with page(browser, base, "/project/") as p:
        p.keyboard.press("/")
        search = p.locator("#search input")
        for query, path in (
            ("gvisor kata", "/post/kernels-containers-vms/"),
            ("proportion to how measurable", "/post/how-to-start-with-ai/"),
            ("automating 15-minute", TLDR_POST),
            ("tl;dr nixos", TLDR_POST),
        ):
            search.clear()
            p.locator("#search-results a").first.wait_for(state="detached")
            search.fill(query)
            p.locator(f'#search-results a[href="{path}"]').wait_for()


@check
def search_index_and_rss_include_tldr_and_contents(browser, base):
    path = "/post/how-to-start-with-ai/"
    phrase = "proportion to how measurable"
    with browser.new_context(base_url=base) as context:
        index = context.request.get("/index.json")
        assert index.ok
        entry = next(entry for entry in index.json() if entry["relpermalink"] == path)
        assert phrase in entry["content"], f"missing TL;DR in search index for {path}"

        for url in ("/index.xml", "/post/index.xml"):
            feed = context.request.get(url)
            assert feed.ok
            items = ET.fromstring(feed.body())
            description = items.findtext(f"./channel/item[guid='{path}']/description")
            assert description and phrase in description, f"missing TL;DR in {url} for {path}"

            for post in (TLDR_POST, "/post/best-python-dev-tooling/"):
                description = items.findtext(f"./channel/item[guid='{post}']/description", "")
                outline = re.search(
                    r"<details><summary>Table of contents</summary>(.*?)</details>", description, re.DOTALL
                )
                assert outline, f"missing TOC in {url} for {post}"
                links = re.findall(r'href="#([^"]+)"', outline[1])
                body = description[outline.end() :]
                assert len(links) > 1 and all(f'id="{link}"' in body for link in links), (url, post, links)
                if post == TLDR_POST:
                    assert description.startswith("<blockquote><p><strong>TL;DR</strong></p>")
                    assert description.index("</blockquote>") < outline.start()


@check
def project_filter_and_search(browser, base):
    with page(browser, base) as p:
        total = p.evaluate("document.querySelectorAll('#projects article.proj').length")
        button = p.locator('#projects button[data-filter="homelab"]')
        expected = int(button.locator(".n").text_content())
        button.click()
        assert p.evaluate(f"{VISIBLE_CARDS}.length") == expected
        p.click('#projects button[data-filter="*"]')
        p.fill("#projects [data-filter-search]", "adaptive")
        titles = p.evaluate(f"{VISIBLE_CARDS}.map(c => c.querySelector('h3').textContent)")
        assert "Adaptive Lighting" in titles and len(titles) < total, titles


@check
def no_errors_in_the_console(browser, base):
    errors = []
    for path in KEY_PAGES:

        def own_error(message, path=path):
            if message.type == "error" and message.location.get("url", "").startswith(base):
                errors.append(f"{path}: {message.text}")

        handlers = {"pageerror": lambda error, path=path: errors.append(f"{path}: {error}"), "console": own_error}
        with page(browser, base, path, on=handlers):
            pass
    assert errors == [], errors


@check(cases=[("light",), ("dark",)])
def axe_finds_nothing_serious(browser, base, scheme):
    axe = Axe()
    found = []
    for path in KEY_PAGES:
        has_tldr = path in (TLDR_POST, LINKED_TLDR_POST)
        options = MOBILE if has_tldr else {}
        states = ("closed", "TL;DR open") if has_tldr else ("default",)
        with page(browser, base, path, color_scheme=scheme, **options) as p:
            for state in states:
                if state == "TL;DR open":
                    p.get_by_role("button", name="TL;DR", exact=True).click()
                    p.locator(".post-bar-tldr-drawer").wait_for()
                    if path == LINKED_TLDR_POST:
                        assert p.locator(".post-bar-tldr-drawer a").first.is_visible()
                for violation in axe.run(p).response["violations"]:
                    if violation["impact"] in ("serious", "critical"):
                        targets = [node["target"] for node in violation["nodes"]][:3]
                        found.append(f"{scheme} {path} {state}: {violation['id']} ({violation['impact']}) {targets}")
    assert found == [], "\n".join(found)


@check
def chart_tips_are_readable_in_both_schemes(browser, base):
    """A chart's hover tip fills its box with --plot-background behind text in the chart's color, so the two must
    contrast in either scheme. A probe rect stands in for the tip, which Plot draws only under the pointer."""
    for scheme in ("light", "dark"):
        with page(browser, base, POST, color_scheme=scheme) as p:
            chart = p.locator(".plot-container svg[class^=plot-]").first
            chart.wait_for()
            box, text = chart.evaluate("""svg => {
                const probe = document.createElementNS("http://www.w3.org/2000/svg", "rect");
                probe.setAttribute("fill", "var(--plot-background)");
                svg.append(probe);
                const colors = [getComputedStyle(probe).fill, getComputedStyle(svg).color];
                probe.remove();
                return colors;
            }""")
            assert contrast(box, text) >= 4.5, f"{scheme}: tip text {text} on {box}"


@check(cases=[("light",), ("dark",)])
def post_tags_are_readable_as_hashtags(browser, base, scheme):
    def check_contrast(link, text, state):
        background, *colors = link.evaluate("""el => {
            // Composite translucent backgrounds and convert color-mix() results to sRGB bytes for contrast().
            const ctx = document.createElement('canvas').getContext('2d');
            ctx.globalCompositeOperation = 'destination-over';
            for (let node = el; node; node = node.parentElement) {
                ctx.fillStyle = getComputedStyle(node).backgroundColor;
                ctx.fillRect(0, 0, 1, 1);
            }
            for (const [i, node] of [el, el.querySelector('.hash')].entries()) {
                ctx.fillStyle = getComputedStyle(node).color;
                ctx.fillRect(i + 1, 0, 1, 1);
            }
            return [0, 1, 2].map(x => `rgb(${[...ctx.getImageData(x, 0, 1, 1).data].slice(0, 3)})`);
        }""")
        ratio = min(contrast(color, background) for color in colors)
        assert ratio >= 4.5, f"{scheme} {text} {state}: {ratio:.2f}:1 ({colors} on {background})"
        return background

    with page(browser, base, TLDR_POST, color_scheme=scheme, reduced_motion="reduce") as p:
        tags = p.locator(".post-end .tags")
        label = tags.locator(".label")
        assert label.inner_text() == "tags"
        actual, muted = label.evaluate("""el => {
            const probe = document.createElement('span');
            probe.style.color = 'var(--muted)';
            el.append(probe);
            const colors = [el, probe].map(node => getComputedStyle(node).color);
            probe.remove();
            return colors;
        }""")
        assert actual == muted, "the tags label should use the muted color"
        tags.scroll_into_view_if_needed()
        links = tags.locator("a.tag").all()
        assert tags.locator('a.tag[href="/tag/nixos/"]').is_visible()
        for i, link in enumerate(links):
            text = link.text_content()
            assert text == text.lower() and link.get_attribute("href") == f"/tag/{text[1:]}/"
            assert text.startswith("#") and link.locator("span.hash").inner_text() == "#"
            assert tags.get_by_role("link", name=text, exact=True).count() == 1, text
            box = link.bounding_box()
            rest = check_contrast(link, text, "rest")
            link.hover()
            hover = check_contrast(link, text, "hover")
            assert hover != rest and link.bounding_box() == box, "hover wash must not shift the tag"
            if i == 0:
                p.mouse.move(0, 0)
                links[1].focus()
                p.keyboard.press("Shift+Tab")
                assert link.evaluate("""el => {
                    const {outlineStyle, outlineWidth} = getComputedStyle(el);
                    return el.matches(':focus-visible') && outlineStyle !== 'none' && outlineWidth !== '0px';
                }""")
                assert check_contrast(link, text, "focus-visible") == hover, "keyboard focus needs the same wash"
        for width in (1440, 390):
            p.set_viewport_size({"width": width, "height": 844})
            assert tags.evaluate("el => el.scrollWidth <= el.clientWidth"), f"tags overflow at {width}px"


@check
def tag_index_and_term_use_slug_titles(browser, base):
    with page(browser, base, "/tags/") as p:
        assert p.locator(".pagination").count() == 0
        tags = p.locator(".terms a").evaluate_all("""links => links.map(a => [
            a.pathname, a.querySelector('.tag-slug')?.textContent, a.querySelector('.hash')?.textContent
        ])""")
        sitemap = p.request.get(f"{base}/sitemap.xml")
        assert sitemap.ok
        sitemap_paths = [urlsplit(loc.text).path for loc in ET.fromstring(sitemap.body()).findall(".//{*}loc")]
        sitemap_tag_paths = sorted(path for path in sitemap_paths if path.startswith("/tag/"))
        assert tags and [path for path, _, _ in tags] == sitemap_tag_paths
        for path, name, prefix in tags:
            assert prefix == "#" and name.startswith("#") and name == name.lower(), (path, name)
            assert path == f"/tag/{name[1:]}/", (path, name)
    with page(browser, base, "/tag/nixos/") as p:
        assert p.locator("h1").inner_text() == "#nixos" and p.locator("h1 .hash").inner_text() == "#"
        assert p.title().startswith("#nixos | ")


@check(cases=[("/post/nix-and-ai/", "repoSizes"), (POST, "electricityCost")])
def chart_tips_stay_in_the_mobile_viewport(browser, base, path, name):
    with page(browser, base, path, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True) as p:
        chart = p.locator(f'.plot-container[data-plot-name="{name}"] svg[class^=plot-]')
        chart.scroll_into_view_if_needed()
        start_scroll, header_bottom = p.evaluate(
            "[scrollY, document.querySelector('.site-header').getBoundingClientRect().bottom]"
        )
        tips = p.locator(".plot-container svg[class^=plot-] g:has(> path[d] + text):visible")
        box = chart.bounding_box()
        targets = []
        if name == "repoSizes":
            for label in ("Homebrew", "nixpkgs unstable"):
                row = chart.get_by_text(label, exact=True).bounding_box()
                targets.append((label, box["x"] + 0.52 * box["width"], row["y"] + row["height"] / 2))
        else:
            for rate, cost in ((0.29, 134), (0.33, 152), (0.08, 37)):
                x, y = chart.evaluate(
                    "(svg, [rate, cost]) => [svg.scale('x').apply(rate), svg.scale('y').apply(cost)]", [rate, cost]
                )
                targets.append((f"At ${rate:.2f}/kWh", box["x"] + x, box["y"] + y))
        for label, x, y in targets:
            if label in ("At $0.33/kWh", "At $0.08/kWh"):
                # The $0.08 tip needs re-anchoring even on browsers where the $0.33 tip already fits.
                near_header = header_bottom + 20
                p.evaluate("top => scrollTo({top, behavior: 'instant'})", start_scroll + y - near_header)
                y = near_header
            p.mouse.move(x, y)
            tip = tips.filter(has_text=label)
            tip.wait_for()
            if label == "Homebrew":
                assert tip.evaluate("""tip => {
                    const rule = tip.ownerSVGElement.querySelector(":scope > g > line:only-child");
                    return rule && Boolean(rule.compareDocumentPosition(tip) & Node.DOCUMENT_POSITION_FOLLOWING);
                }"""), "the Homebrew tip must paint over the zero rule"
            bounds = tips.evaluate_all("""tips => tips.map(tip => {
                const {left, right, top, bottom} = tip.getBoundingClientRect();
                return [left, right, top, bottom];
            })""")
            assert bounds and all(
                0 <= left <= right <= 390 and header_bottom <= top <= bottom <= 844
                for left, right, top, bottom in bounds
            ), (label, header_bottom, bounds)
            assert p.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")


@check
def simultaneous_chart_tips_keep_their_native_placement(browser, base):
    path = "/post/designing-functions-for-ai/"
    container = '.plot-container[data-plot-name="githubShapes"]'
    w, h = 560, 844
    with page(browser, base, path, viewport={"width": w, "height": h}, is_mobile=True, locale="en-US") as p:
        chart = p.locator(f"{container} svg[class^=plot-]").first
        tips = chart.locator("g:has(> path[d] + text):visible")
        # Find the right edge with native font metrics, allowing for the point moving left as the chart shrinks.
        for _ in range(8):
            p.wait_for_function("""selector => {
                const container = document.querySelector(selector);
                const svg = container?.querySelector('svg[class^="plot-"]');
                return svg && Number(svg.getAttribute("width")) === container.clientWidth;
            }""", arg=container)
            chart.scroll_into_view_if_needed()
            x, y = chart.evaluate("""svg => {
                const {left, top} = svg.getBoundingClientRect(), band = svg.scale("x");
                return [left + band.apply("2 fns") + band.bandwidth / 2, top + svg.scale("y").apply(95)];
            }""")
            p.mouse.move(x, y)
            average = tips.filter(has_text="83/100").bounding_box()
            assert average, "missing average tip"
            right = average["x"] + average["width"]
            gap = w - right
            assert gap >= 0, (w, gap, average)
            if gap < 8:
                break
            w -= max(1, int(gap - 3))
            p.set_viewport_size({"width": w, "height": h})
        else:
            raise AssertionError(f"could not place the average tip within 8px of the edge (last gap: {gap}px)")
        model = tips.filter(has_text="19/20 (95%)").bounding_box()
        assert model and model["y"] + model["height"] <= average["y"], (model, average)
        assert w - 8 < right <= w, (w, average)
        print(f"    githubShapes: viewport width {w}px, average tip gap {gap:.3f}px")


@check
def plain_post_stays_light(browser, base):
    """A plain post loads under 300 KB in under 20 requests, not counting the comments (analytics are blocked).
    The local server sends files uncompressed, so each response counts at its gzip size, as Cloudflare Pages serves text."""
    responses = []
    with page(browser, base, PLAIN_POST, on={"response": lambda response: responses.append(response)}):
        sizes = {}
        for response in responses:
            if not any(host in response.url for host in UNBUDGETED):
                body = response.body()
                sizes[response.url] = min(len(body), len(gzip.compress(body)))
    print(f"    {PLAIN_POST}: {len(sizes)} requests, {sum(sizes.values()):,} bytes compressed")
    assert len(sizes) < 20 and sum(sizes.values()) < 300_000, sizes


@check
def works_without_javascript(browser, base):
    with page(browser, base, java_script_enabled=False, color_scheme="dark") as p:
        visible, total = p.evaluate(
            f"[{VISIBLE_CARDS}.length, document.querySelectorAll('#projects article.proj').length]"
        )
        assert total and visible == total, (visible, total)
        assert not p.evaluate("document.querySelector('[data-filter-toolbar]').getClientRects().length")
        assert not p.evaluate("[...document.querySelectorAll('.needs-js')].some(e => e.getClientRects().length)")
        assert p.evaluate("getComputedStyle(document.body).backgroundColor") == DARK_BACKGROUND
        p.click('#site-menu a[href="/#publications"]')
        assert p.url.endswith("/#publications")
        p.goto("/post/")
        p.click("ul.w1 > li .blog-title a >> nth=0")
        assert "/post/" in p.url and p.url != f"{base}/post/"


@check(cases=[(1440,), (390,)])
def home_blog_posts_show_more(browser, base, width):
    options = MOBILE if width == 390 else {}
    rows = "#blog-posts ul.w1 > li"
    with page(browser, base, **options) as p:
        more = p.locator("#blog-posts .blog-more")
        show = more.get_by_role("button", name="Show 10 more", exact=True)
        archive = more.get_by_role("link", name=re.compile(r"^All \d+$"))
        posts = p.locator(rows)
        titles = posts.locator("h3.blog-title > a")
        template = p.locator("#blog-posts template[data-blog-more-items]")
        status = more.locator('[aria-live="polite"]')
        visible_posts = p.locator(f"{rows}:visible")
        counts = posts.count(), visible_posts.count(), titles.count()
        assert counts == (10, 10, 10), f"expected 10 initial rows, visible rows and title links, got {counts}"
        assert show.is_visible() and archive.is_visible(), "missing homepage blog-post pills"
        href = archive.get_attribute("href")
        assert href == "/post/", f"All pill should link to /post/, got {href!r}"
        total = int(archive.inner_text().split()[-1])
        assert total > 20, f"need more than 20 posts to test multiple batches, got {total}"
        remaining = template.evaluate("el => el.content.children.length")
        assert remaining == total - 10, f"template should hold the remaining {total - 10} posts, got {remaining}"

        first, second = more.evaluate("""el => ["button", "a"].map(
          selector => el.querySelector(selector).getBoundingClientRect().toJSON()
        )""")
        assert abs(first["y"] - second["y"]) <= 1, f"pills should share a row: y={first['y']}, {second['y']}"
        assert 0 <= first["x"] < second["x"], f"Show more should be on-screen left of All: x={first['x']}, {second['x']}"
        assert second["right"] <= width + 0.5, f"All pill ends at {second['right']}px in a {width}px viewport"
        assert p.evaluate("""() => {
          const root = document.documentElement;
          return root.scrollWidth <= root.clientWidth && document.body.scrollWidth <= root.clientWidth;
        }"""), "the homepage overflows horizontally"

        p.emulate_media(media="print")
        assert more.is_hidden(), "homepage blog-post pills should be hidden in print"
        p.emulate_media(media="screen")

        show = more.locator("button")
        shown = 10
        while shown < total:
            batch = min(10, total - shown)
            label = show.inner_text()
            assert label == f"Show {batch} more", f"after {shown} posts, expected 'Show {batch} more', got {label!r}"
            if shown + batch < total:
                show.click()
                announcement = status.inner_text()
                expected = f"Showing {shown + batch} of {total} blog posts"
                assert announcement == expected, f"expected batch announcement {expected!r}, got {announcement!r}"
            else:
                show.press("Enter")
                assert titles.nth(shown).evaluate("el => el === document.activeElement"), (
                    "keyboard reveal of the final batch should focus its first new title link"
                )
            shown += batch
            counts = posts.count(), visible_posts.count(), titles.count()
            assert counts == (shown, shown, shown), f"expected {shown} rows, visible rows and title links, got {counts}"

        assert show.is_hidden(), "Show more should be hidden after the final batch"
        assert archive.is_visible(), "All pill should stay visible after the final batch"
        assert template.count() == 0, "the posts template should be removed after the final batch"
        announcement = status.inner_text()
        expected = f"Showing all {total} blog posts"
        assert announcement == expected, f"expected final announcement {expected!r}, got {announcement!r}"
        dates = posts.locator("time").evaluate_all("times => times.map(time => time.dateTime)")
        assert dates == sorted(dates, reverse=True), "revealed posts should stay in newest-first date order"

    with page(browser, base, java_script_enabled=False, **options) as p:
        counts = p.locator(rows).count(), p.locator(f"{rows}:visible").count()
        assert counts == (10, 10), f"expected 10 rows and visible rows without JavaScript, got {counts}"
        show = p.locator("#blog-posts .blog-more button.needs-js")
        assert show.count() == 1 and show.is_hidden(), "Show more should be present but hidden without JavaScript"
        archive = p.locator("#blog-posts .blog-more").get_by_role("link", name=f"All {total}", exact=True)
        assert archive.is_visible(), "All pill should stay visible without JavaScript"
        href = archive.get_attribute("href")
        assert href == "/post/", f"All pill should link to /post/ without JavaScript, got {href!r}"


@check
def post_bar_toggles_tldr_and_contents(browser, base):
    with page(browser, base, TLDR_POST, **MOBILE) as p:
        bar = p.locator(".post-bar")
        tldr = bar.get_by_role("button", name="TL;DR", exact=True)
        toc = bar.get_by_role("button", name="Contents", exact=True)
        tldr_drawer = bar.locator(".post-bar-tldr-drawer")
        toc_drawer = bar.locator(".post-bar-toc-drawer")
        assert tldr.is_visible() and toc.is_visible()

        def check_mobile_layout(drawer=None):
            bounds = bar.bounding_box()
            pill = tldr.bounding_box()
            assert bounds["y"] == pill["y"] == toc.bounding_box()["y"]
            if drawer:
                panel = drawer.bounding_box()
                assert panel["width"] == bounds["width"] and panel["y"] >= pill["y"] + pill["height"]
            assert p.evaluate("""() => {
              const root = document.documentElement;
              return root.scrollWidth <= root.clientWidth && document.body.scrollWidth <= root.clientWidth;
            }"""), "the post overflows horizontally"

        check_mobile_layout()
        assert tldr_drawer.is_hidden() and toc_drawer.is_hidden()
        tldr.click()
        assert tldr_drawer.is_visible() and tldr.get_attribute("aria-expanded") == "true"
        check_mobile_layout(tldr_drawer)
        tldr.click()
        assert tldr_drawer.is_hidden() and tldr.get_attribute("aria-expanded") == "false"
        tldr.click()
        toc.click()
        assert tldr_drawer.is_hidden() and toc_drawer.is_visible()
        check_mobile_layout(toc_drawer)

        link = toc_drawer.locator("a").first
        link.focus()
        p.keyboard.press("Escape")
        assert toc_drawer.is_hidden() and toc.evaluate("el => el === document.activeElement")
        toc.click()
        target = link.get_attribute("href")
        link.click()
        assert toc_drawer.is_hidden() and p.url.endswith(target)
        toc.click()
        assert toc_drawer.is_visible()
        p.set_viewport_size({"width": 1440, "height": 900})
        assert tldr.is_visible() and toc.is_hidden() and toc_drawer.is_hidden()

    with page(browser, base, POST) as p:
        assert p.locator(".post-bar").is_hidden() and p.locator(".rail").is_visible()
    with page(browser, base, POST, **MOBILE) as p:
        bar = p.locator(".post-bar")
        assert bar.get_by_role("button", name="Contents", exact=True).is_visible()
        assert bar.get_by_role("button").count() == 1

    with page(browser, base, TLDR_POST, java_script_enabled=False, **MOBILE) as p:
        details = p.locator(".post-bar > details")
        assert details.count() == 2 and p.locator(".post-bar > details[open]").count() == 0
        details.filter(has_text="TL;DR").locator("summary").click()
        assert p.locator(".post-bar > details.post-bar-tldr[open] .post-bar-tldr-drawer").is_visible()


@check
def post_bar_reveals_find_matches_and_leaves_search_escape_alone(browser, base):
    with page(browser, base, TLDR_POST, **MOBILE) as p:
        bar = p.locator(".post-bar")
        tldr = bar.get_by_role("button", name="TL;DR", exact=True)
        toc = bar.get_by_role("button", name="Contents", exact=True)
        tldr_drawer = bar.locator(".post-bar-tldr-drawer")
        toc_drawer = bar.locator(".post-bar-toc-drawer")
        assert tldr_drawer.get_attribute("hidden") == "until-found"
        assert tldr_drawer.evaluate("el => getComputedStyle(el).contentVisibility") == "hidden"
        assert tldr_drawer.evaluate("el => el.getBoundingClientRect().height") == 0
        assert toc_drawer.get_attribute("hidden") == ""
        assert bar.bounding_box()["height"] == bar.locator(".post-bar-pills").bounding_box()["height"]

        toc.click()
        assert toc_drawer.is_visible()
        # Text fragments exercise Chromium's native beforematch without its browser Find UI.
        p.goto(f"{p.url}#:~:text={quote('leaves behind a machine nobody can reproduce')}")
        tldr_drawer.wait_for()
        assert tldr.get_attribute("aria-expanded") == "true"
        assert toc_drawer.get_attribute("hidden") == "" and toc.get_attribute("aria-expanded") == "false"

        p.keyboard.press("/")
        search = p.locator("#search")
        search.locator("input").fill("nixos")
        search.locator("#search-results a").first.wait_for()
        p.keyboard.press("Escape")
        assert search.is_hidden() and tldr_drawer.is_visible()


@check
def contents_landmark_exists_only_when_open(browser, base):
    with page(browser, base, LINKED_TLDR_POST, **MOBILE) as p:
        cdp = p.context.new_cdp_session(p)

        def landmark():
            nodes = cdp.send("Accessibility.getFullAXTree")["nodes"]
            return next(
                (
                    node
                    for node in nodes
                    if not node["ignored"]
                    and node.get("role", {}).get("value") == "navigation"
                    and node.get("name", {}).get("value") == "Table of contents"
                ),
                None,
            )

        assert landmark() is None, "collapsed Contents exposes a navigation landmark"
        p.get_by_role("button", name="Contents", exact=True).click()
        opened = landmark()
        assert opened and opened["childIds"]
        assert p.get_by_role("navigation", name="Table of contents", exact=True).get_by_role("link").first.is_visible()


@check(cases=[(True,), (False,)])
def post_tldr_prints_without_controls(browser, base, javascript):
    with page(browser, base, TLDR_POST, java_script_enabled=javascript, **MOBILE) as p:
        bar = p.locator(".post-bar")
        drawer = bar.locator(".post-bar-tldr-drawer")
        assert drawer.is_hidden()
        p.emulate_media(media="print")
        assert drawer.is_visible(), "the closed TL;DR is missing in print"
        assert drawer.locator("p").first.bounding_box()["height"] > 0
        assert drawer.evaluate("el => getComputedStyle(el, '::before').content") == '"TL;DR"'
        assert bar.locator(".post-bar-pill:visible, .post-bar-toc-drawer:visible").count() == 0
        if not javascript:
            assert bar.locator("details.post-bar-tldr").evaluate("el => getComputedStyle(el).display") == "block"


@check(cases=[(width, start) for width in (1440, 390) for start in ("/", POST)])
def menu_links_land_on_their_sections(browser, base, width, start):
    """Each menu link, followed from the homepage and from a post, shows its section's heading near the top, below
    the sticky header."""
    off = []
    with page(browser, base, start, viewport={"width": width, "height": 900}) as p:
        for href in p.eval_on_selector_all("#site-menu a", "links => links.map(a => a.getAttribute('href'))"):
            p.goto(start, wait_until="networkidle")
            if width < 920:
                p.click(".menu-btn")
            p.click(f'#site-menu a[href="{href}"]')
            p.wait_for_url(f"**{href}")
            settle(p)
            top = p.eval_on_selector(f"{href[1:]} :is(h1, h2)", "h => h.getBoundingClientRect().top")
            bottom = p.eval_on_selector(".site-header", "h => h.getBoundingClientRect().bottom")
            # The last section cannot rise further once the page is scrolled to its end, and the first one starts at
            # the header with the avatar above its heading on small screens.
            at_end = p.evaluate("innerHeight + scrollY >= document.documentElement.scrollHeight - 2")
            at_start = p.evaluate("scrollY") == 0
            if not (top >= bottom and (top - bottom <= 160 or at_end or at_start)):
                off.append(f"{width}px from {start}: {href} heading top {top:.0f}, header bottom {bottom:.0f}")
    assert off == [], off


@check
def keyboard_reaches_the_header(browser, base):
    """Tab from the top reaches the skip link, the brand, every menu link, search and the theme menu, in that order,
    each with a visible focus ring."""
    with page(browser, base) as p:
        menu = p.eval_on_selector_all("#site-menu a", "links => links.map(a => a.textContent.trim())")
        expected = ["Skip to content", p.text_content(".site-header .brand").strip(), *menu, "Search", "Color theme"]
        reached = []
        for _ in expected:
            p.keyboard.press("Tab")
            reached.append(
                p.evaluate(
                    """() => {
                      const el = document.activeElement, style = getComputedStyle(el);
                      const ring = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
                      return [el.getAttribute("aria-label") || el.textContent.trim(), ring];
                    }"""
                )
            )
        assert [name for name, _ in reached] == expected, reached
        assert all(ring for _, ring in reached), reached


def screenshots(browser: Browser, base: str, out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    for scheme in ("light", "dark"):
        for width in (1440, 390):
            for name, path in SCREENSHOTS.items():
                options = {"color_scheme": scheme, "viewport": {"width": width, "height": 900}}
                with page(browser, base, path, **options) as p:
                    p.wait_for_timeout(500)
                    p.screenshot(path=out / f"{name}-{width}-{scheme}.png", full_page=name not in ("home", "search"))
    print(f"screenshots in {out}")


def run(function: Callable[..., None], case: tuple, base: str) -> str | None:
    """Run one case of a check in its own Chromium, as Playwright's sync API takes one instance per thread, and return
    the error it raised, if any."""
    try:
        with sync_playwright() as playwright:
            function(playwright.chromium.launch(executable_path=CHROMIUM), base, *case)
    except Exception as error:  # noqa: BLE001 - one broken check or Chromium launch must not hide the others
        return f"{type(error).__name__}: {error}"
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("build", nargs="?", type=Path, help="a built site (default: build the working tree)")
    parser.add_argument("--screenshots", type=Path, metavar="OUT_DIR", help="also write the screenshot set here")
    parser.add_argument("--no-checks", action="store_true", help="only write the screenshots")
    args = parser.parse_args()
    checks = [] if args.no_checks else CHECKS
    failed = 0
    with tempfile.TemporaryDirectory(prefix="browser-check-") as tmp:
        base = serve(args.build or build(Path(tmp) / "public"))
        with ThreadPoolExecutor() as pool:
            errors = pool.map(lambda check: run(*check, base), checks)
            for (function, case), error in zip(checks, errors):
                name = function.__name__ + (f"[{', '.join(map(str, case))}]" if case else "")
                failed += error is not None
                print(f"FAIL {name}: {error}" if error else f"ok   {name}")
        if args.screenshots:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=CHROMIUM)
                screenshots(browser, base, args.screenshots)
                browser.close()
    if checks:
        print(f"{len(checks) - failed} of {len(checks)} checks passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
