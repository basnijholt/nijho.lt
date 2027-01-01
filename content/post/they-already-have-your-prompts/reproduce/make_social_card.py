#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["playwright"]
# ///
"""Social card: a green-bar printout where the diff is blacked out and everything around it is not.

Writes `../featured.png` (2400x1260) with the Chromium found on `PATH`.
The fonts (all OFL, from google/fonts) are downloaded on first run.
The code on the printout is made up.
"""

from __future__ import annotations

import base64
import random
import shutil
import urllib.request
from pathlib import Path
from xml.sax.saxutils import escape

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
CACHE = Path.home() / ".cache" / "social-card-fonts"
GOOGLE_FONTS = "https://raw.githubusercontent.com/google/fonts/main/ofl"
FONTS = {
    "Courier": "courierprime/CourierPrime-Regular.ttf",
    "CourierBold": "courierprime/CourierPrime-Bold.ttf",
    "Hand": "caveat/Caveat%5Bwght%5D.ttf",
    "Stamp": "oswald/Oswald%5Bwght%5D.ttf",
}
INK, RED_INK, DIFF_RED, DIFF_GREEN = "#1f1d1a", "#c1121f", "#a4161a", "#1b6e3a"
CHAR = 17.4  # Courier Prime advance width at 29px
X = 92


def font_face(name: str, path: str) -> str:
    CACHE.mkdir(parents=True, exist_ok=True)
    file = CACHE / f"{name}.ttf"
    if not file.exists():
        urllib.request.urlretrieve(f"{GOOGLE_FONTS}/{path}", file)
    data = base64.b64encode(file.read_bytes()).decode()
    return f"@font-face {{ font-family: {name}; src: url(data:font/ttf;base64,{data}); }}"


def text(x: float, y: float, s: str, font: str = "Courier", size: float = 29, fill: str = INK, extra: str = "") -> str:
    return (
        f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" fill="{fill}" '
        f'xml:space="preserve" {extra}>{escape(s)}</text>'
    )


def paper() -> str:
    bands = "".join(f'<rect x="0" y="{y}" width="1200" height="84" fill="#dfead9"/>' for y in range(18, 630, 168))
    holes = "".join(
        f'<circle cx="{cx}" cy="{cy}" r="10" fill="#3a3631"/>'
        f'<path d="M{cx - 10} {cy} a10 10 0 0 1 20 0" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="3"/>'
        for cx in (26, 1174)
        for cy in range(22, 630, 42)
    )
    perforations = "".join(
        f'<line x1="{x}" y1="0" x2="{x}" y2="630" stroke="#8d897e" stroke-width="1.5" stroke-dasharray="3 5"/>'
        for x in (52, 1148)
    )
    return f'<rect width="1200" height="630" fill="#f6f3e9"/>{bands}{perforations}{holes}'


def marker(x0: float, x1: float, y: float, seed: int) -> str:
    """A hand-pulled black marker: one broad pass plus two slanted, uneven ones."""
    rng = random.Random(seed)
    passes = [  # (start offset, end offset, dy at start, dy at end, width, opacity)
        (0, 0, 0, 0, 22, 0.97),
        (-10, -34, -7, -12, 12, 0.88),
        (14, 12, 12, 6, 11, 0.88),
        (-4, -8, 5, -4, 9, 0.8),
    ]
    strokes = "".join(
        f'<path d="M{x0 + a} {y + dy0} Q {(x0 + x1) / 2} {y + (dy0 + dy1) / 2 + rng.uniform(-6, 6)}, {x1 + b} {y + dy1}" '
        f'stroke="#11100e" stroke-width="{w}" stroke-opacity="{o}" stroke-linecap="round" fill="none"/>'
        for a, b, dy0, dy1, w, o in passes
    )
    return f'<g filter="url(#rough)">{strokes}</g>'


def highlight(x0: float, x1: float, y: float) -> str:
    return (
        f'<g filter="url(#rough)" style="mix-blend-mode:multiply">'
        f'<path d="M{x0} {y - 7} L{x1} {y - 11} L{x1 - 5} {y + 14} L{x0 + 4} {y + 17} Z" fill="#ffe436"/></g>'
    )


def card() -> str:
    y_old, y_minus, y_plus, y_new = 192, 296, 338, 480
    old = '        return password == "hunter2"'
    new = "        return check(password, user.hash)"
    parts = [
        paper(),
        highlight(X + 8 * CHAR - 8, X + len(old) * CHAR + 8, y_old - 9),
        highlight(X + 8 * CHAR - 8, X + len(new) * CHAR + 8, y_new - 9),
        text(X, 56, "> fix the login, demo is in ten minutes", "CourierBold"),
        text(X, 112, "• Read auth.py", "CourierBold"),
        text(X, 152, "    def login(user, password):"),
        text(X, y_old, old),
        text(X, 256, "• Edited auth.py", "CourierBold"),
        text(X, y_minus, "  -", "CourierBold", fill=DIFF_RED),
        text(X, y_plus, "  +", "CourierBold", fill=DIFF_GREEN),
        marker(X + 4.6 * CHAR, X + 35 * CHAR, y_minus - 9, 3),
        marker(X + 4.6 * CHAR, X + 39 * CHAR, y_plus - 9, 8),
        text(X, 400, "• Ran cat auth.py", "CourierBold"),
        text(X, 440, "    def login(user, password):"),
        text(X, y_new, new),
        text(X, 544, "• Ran cat .env", "CourierBold"),
        text(X, 586, "    DATABASE_URL=postgres://prod"),
        # rubber stamp
        '<g transform="translate(948 310) rotate(-9)" filter="url(#stamp)" style="mix-blend-mode:multiply">',
        f'<rect x="-172" y="-56" width="344" height="112" rx="12" fill="none" stroke="{RED_INK}" stroke-width="8"/>',
        f'<rect x="-160" y="-44" width="320" height="88" rx="6" fill="none" stroke="{RED_INK}" stroke-width="3"/>',
        text(0, 20, "DIFF DELETED", "Stamp", 54, RED_INK, 'text-anchor="middle" font-weight="700" letter-spacing="2"'),
        "</g>",
        # red pen
        f'<g filter="url(#pen)" fill="none" stroke="{RED_INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">',
        '<path d="M858 152 C 820 140, 775 165, 728 185"/><path d="M748 165 L726 186 L756 190"/>',
        '<path d="M896 508 C 880 480, 850 465, 818 469"/><path d="M838 454 L815 469 L838 484"/>',
        "</g>",
        text(868, 164, "still here", "Hand", 58, RED_INK, 'font-weight="700" transform="rotate(-4 868 164)"'),
        text(860, 550, "also still here", "Hand", 58, RED_INK, 'font-weight="700" transform="rotate(-3 860 550)"'),
    ]
    faces = "".join(font_face(name, path) for name, path in FONTS.items())
    filters = """
    <filter id="rough" x="-5%" y="-40%" width="110%" height="180%">
      <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed="4"/>
      <feDisplacementMap in="SourceGraphic" scale="7" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="pen" x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="9"/>
      <feDisplacementMap in="SourceGraphic" scale="3"/>
    </filter>
    <filter id="stamp" x="-10%" y="-20%" width="120%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="2" result="grain"/>
      <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -6 0 0 0 4.1" result="wear"/>
      <feComposite in="SourceGraphic" in2="wear" operator="in" result="worn"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="5" result="warp"/>
      <feDisplacementMap in="worn" in2="warp" scale="4"/>
    </filter>
"""
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">'
        f"<style>{faces}</style><defs>{filters}</defs>{''.join(parts)}</svg>"
    )


def render(svg: str, out: Path) -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=2)
        page.set_content(f"<style>body{{margin:0}}svg{{display:block}}</style>{svg}")
        page.evaluate("document.fonts.ready")
        page.screenshot(path=out)
        browser.close()


if __name__ == "__main__":
    render(card(), HERE.parent / "featured.png")
