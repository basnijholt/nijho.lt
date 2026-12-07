#!/usr/bin/env python3
"""Generate the social / OpenGraph preview card for this post.

Writes `social-card.svg` next to this script and rasterizes `../featured.png`
(2400x1260) via `rsvg-convert` (librsvg).

The SVG filename intentionally omits "featured" so Hugo's
`(.Resources.ByType "image").GetMatch "*featured*"` always resolves to
`featured.png`.

Facts mirror `../index.md` and the `ruleAudit`, `abTrapEval`, and
`learnerBeforeAfter` plots in `../plots.js`.
"""

from __future__ import annotations

import argparse
import glob
import shutil
import subprocess
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).resolve().parent
SVG_PATH = HERE / "social-card.svg"
PNG_PATH = HERE.parent / "featured.png"

SANS = "'Inter', 'DejaVu Sans', system-ui, sans-serif"
MONO = "'JetBrains Mono', 'JetBrainsMono Nerd Font', 'DejaVu Sans Mono', 'Fira Code', monospace"

TEAL, TEAL_DEEP, TEAL_SOFT = "#2dd4bf", "#0f766e", "#99f6e4"
AMBER, AMBER_DEEP, AMBER_SOFT = "#fb923c", "#c2410c", "#fed7aa"

CARD_X, CARD_W = 620, 516
BEFORE_Y, BEFORE_H = 56, 222
AFTER_Y, AFTER_H = 348, 226
KEY_X = CARD_X + 26
VAL_X = CARD_X + 130
TRACK_W = CARD_W - 2 * (KEY_X - CARD_X)
TRACK_RIGHT = KEY_X + TRACK_W

# Each value is a list of (text, is_code) segments; code segments render in monospace.
BEFORE_ROWS: list[tuple[str, list[tuple[str, bool]]]] = [
    ("TRIGGER", [("Every 10 tool steps (~once per message)", False)]),
    ("PROMPT", [('"Be ACTIVE"', True), (" \u2192 ~9 in 10 runs edited a skill", False)]),
    ("LIBRARY", [("32 learned skills grew to 6.1 MB", False)]),
]
AFTER_ROWS: list[tuple[str, list[tuple[str, bool]]]] = [
    ("TRIGGER", [("Corrections, tool failures, or skill errors", False)]),
    ("FALSE EDITS", [("3/12 \u2192 0/12 on sessions to skip", False)]),
]

# (value, label, tone, card width)
METRICS: list[tuple[str, str, str, int]] = [
    ("60% waste", "in 100 audited rules", AMBER, 166),
    ("4.5x fewer", "tokens, 0 trap errors", TEAL, 174),
    ("12x fewer", "daily skill reviews", "#f8fafc", 156),
]
METRIC_GAP = 10


def learner_card(
    *,
    y: int,
    height: int,
    title: str,
    badge: str,
    badge_w: int,
    tone: str,
    tone_deep: str,
    tone_soft: str,
    chart: str,
    rows: list[tuple[str, list[tuple[str, bool]]]],
) -> str:
    clip_id = f"clip-card-{y}"
    badge_x = CARD_X + CARD_W - 22 - badge_w
    parts = [
        f'  <clipPath id="{clip_id}"><rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{height}" rx="14"/></clipPath>',
        f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{height}" rx="14" fill="#151d29"/>',
        f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{height}" rx="14" fill="{tone}" fill-opacity="0.05"/>',
        f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="4" fill="{tone}" clip-path="url(#{clip_id})"/>',
        (
            f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{height}" rx="14" fill="none" '
            f'stroke="{tone}" stroke-opacity="0.45" stroke-width="1.5"/>'
        ),
        (
            f'  <text x="{KEY_X}" y="{y + 44}" font-family="{SANS}" font-size="19" font-weight="800" '
            f'fill="{tone}">{escape(title)}</text>'
        ),
        (
            f'  <rect x="{badge_x}" y="{y + 24}" width="{badge_w}" height="26" rx="13" fill="{tone_deep}" '
            f'fill-opacity="0.22" stroke="{tone}" stroke-opacity="0.55"/>'
        ),
        (
            f'  <text x="{badge_x + badge_w / 2:.1f}" y="{y + 41.5}" text-anchor="middle" font-family="{MONO}" '
            f'font-size="12" font-weight="700" letter-spacing="0.1em" fill="{tone_soft}">{escape(badge)}</text>'
        ),
        (
            f'  <line x1="{KEY_X}" y1="{y + 66}" x2="{TRACK_RIGHT}" y2="{y + 66}" '
            f'stroke="#334155" stroke-opacity="0.8" stroke-width="1"/>'
        ),
        chart,
    ]
    for idx, (key, segments) in enumerate(rows):
        base = y + height - 23 - (len(rows) - idx - 1) * 26
        parts.append(
            f'  <text x="{KEY_X}" y="{base}" font-family="{MONO}" font-size="11" font-weight="700" '
            f'letter-spacing="0.08em" fill="#94a3b8">{escape(key)}</text>'
        )
        spans = "".join(
            f'<tspan font-family="{MONO}" font-size="14" fill="{tone_soft}">{escape(text)}</tspan>'
            if is_code
            else f"<tspan>{escape(text)}</tspan>"
            for text, is_code in segments
        )
        parts.append(
            f'  <text x="{VAL_X}" y="{base}" font-family="{SANS}" font-size="15" fill="#e2e8f0" '
            f'xml:space="preserve">{spans}</text>'
        )
    return "\n".join(parts)


def audit_bar(y: int) -> str:
    # Shares of the 100 audited rules. Only the ends of the stacked bar are rounded.
    segments = [
        (40, "40% keep", "24% local traps · 16% prefs", TEAL, TEAL_SOFT, 0.45),
        (60, "60% waste", "28% generic · 19% stale · 13% dupes", AMBER, AMBER_SOFT, 0.42),
    ]
    parts = [f'  <clipPath id="clip-audit"><rect x="{KEY_X}" y="{y}" width="{TRACK_W}" height="22" rx="5"/></clipPath>']
    x = float(KEY_X)
    for share, label, legend, tone, soft, opacity in segments:
        width = TRACK_W * share / 100
        center = x + width / 2
        parts.extend(
            [
                f'  <rect x="{x:.1f}" y="{y}" width="{width:.1f}" height="22" fill="{tone}" fill-opacity="{opacity}" '
                f'stroke="{tone}" stroke-width="1.4" clip-path="url(#clip-audit)"/>',
                f'  <text x="{center:.1f}" y="{y + 15.5}" text-anchor="middle" font-family="{MONO}" '
                f'font-size="12" font-weight="700" fill="#f8fafc">{escape(label)}</text>',
                f'  <text x="{center:.1f}" y="{y + 41}" text-anchor="middle" font-family="{SANS}" '
                f'font-size="11.5" fill="{soft}">{escape(legend)}</text>',
            ]
        )
        x += width
    return "\n".join(parts)


def token_bars(y: int) -> str:
    bloated_tokens = 3_622_631
    bars = [
        ("Bloated live", bloated_tokens, "3.62M tok · 3/30 errors", AMBER, AMBER_SOFT, 0.42),
        ("Compact", 809_388, "0.81M tok · 0/30 errors · 92% score", TEAL, TEAL_SOFT, 0.45),
    ]
    parts: list[str] = []
    for idx, (name, tokens, label, tone, soft, opacity) in enumerate(bars):
        base = y + idx * 38
        width = TRACK_W * tokens / bloated_tokens
        # Labels sit above the bars, so their positions do not depend on token count.
        parts.extend(
            [
                f'  <text x="{KEY_X}" y="{base}" font-family="{SANS}" font-size="13" font-weight="700" '
                f'fill="#e2e8f0">{escape(name)}</text>',
                f'  <text x="{TRACK_RIGHT}" y="{base}" text-anchor="end" font-family="{MONO}" '
                f'font-size="12" fill="{soft}">{escape(label)}</text>',
                f'  <rect x="{KEY_X}" y="{base + 7}" width="{TRACK_W}" height="13" rx="4" fill="#1e293b"/>',
                f'  <rect x="{KEY_X}" y="{base + 7}" width="{width:.3f}" height="13" rx="4" fill="{tone}" '
                f'fill-opacity="{opacity}" stroke="{tone}" stroke-width="1.2"/>',
            ]
        )
    return "\n".join(parts)


def transition() -> str:
    center = CARD_X + CARD_W // 2
    gap_top, gap_bottom = BEFORE_Y + BEFORE_H, AFTER_Y
    pill_w, pill_h = 260, 28
    pill_y = (gap_top + gap_bottom - pill_h) // 2
    return "\n".join(
        [
            f'  <line x1="{center}" y1="{gap_top}" x2="{center}" y2="{gap_bottom - 13}" stroke="{TEAL}" stroke-width="2.5"/>',
            f'  <polygon points="{center - 8},{gap_bottom - 15} {center + 8},{gap_bottom - 15} '
            f'{center},{gap_bottom - 2}" fill="{TEAL}"/>',
            f'  <rect x="{center - pill_w // 2}" y="{pill_y}" width="{pill_w}" height="{pill_h}" rx="14" '
            f'fill="#0f2826" stroke="{TEAL}" stroke-width="1.3"/>',
            f'  <text x="{center}" y="{pill_y + 18.5}" text-anchor="middle" font-family="{SANS}" '
            f'font-size="13" font-weight="700" fill="{TEAL_SOFT}">Evidence gate + 64 KB cap</text>',
        ]
    )


def build_svg() -> str:
    dots = "".join(f'<circle cx="{cx}" cy="{cy}" r="1.4"/>' for cx in range(44, 591, 36) for cy in range(44, 600, 36))

    before = learner_card(
        y=BEFORE_Y,
        height=BEFORE_H,
        title="Before: step-counter learner",
        badge="163 / DAY",
        badge_w=118,
        tone=AMBER,
        tone_deep=AMBER_DEEP,
        tone_soft=AMBER_SOFT,
        chart=audit_bar(BEFORE_Y + 78),
        rows=BEFORE_ROWS,
    )
    after = learner_card(
        y=AFTER_Y,
        height=AFTER_H,
        title="After: evidence-gated learner",
        badge="13.5 / DAY",
        badge_w=126,
        tone=TEAL,
        tone_deep=TEAL_DEEP,
        tone_soft=TEAL_SOFT,
        chart=token_bars(AFTER_Y + 86),
        rows=AFTER_ROWS,
    )

    metric_parts: list[str] = []
    mx = 0
    for value, label, tone, width in METRICS:
        metric_parts.append(
            f'    <rect x="{mx}" y="0" width="{width}" height="82" rx="10" fill="#151d29" stroke="#263244" stroke-width="1.2"/>'
        )
        metric_parts.append(
            f'    <text x="{mx + 16}" y="35" font-family="{SANS}" font-size="20" font-weight="800" '
            f'fill="{tone}">{escape(value)}</text>'
        )
        metric_parts.append(
            f'    <text x="{mx + 16}" y="59" font-family="{SANS}" font-size="13" fill="#94a3b8">{escape(label)}</text>'
        )
        mx += width + METRIC_GAP

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1120"/>
      <stop offset="55%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <radialGradient id="glow-teal" cx="78%" cy="80%" r="42%">
      <stop offset="0%" stop-color="{TEAL}" stop-opacity="0.13"/>
      <stop offset="100%" stop-color="{TEAL}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-amber" cx="76%" cy="22%" r="42%">
      <stop offset="0%" stop-color="{AMBER}" stop-opacity="0.13"/>
      <stop offset="100%" stop-color="{AMBER}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-left" cx="12%" cy="40%" r="36%">
      <stop offset="0%" stop-color="{TEAL_DEEP}" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="{TEAL_DEEP}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="accent-line" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="{AMBER}"/>
      <stop offset="100%" stop-color="{TEAL}"/>
    </linearGradient>
  </defs>

  <!-- Background & ambient glows -->
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow-left)"/>
  <rect width="1200" height="630" fill="url(#glow-teal)"/>
  <rect width="1200" height="630" fill="url(#glow-amber)"/>

  <!-- Subtle dot grid on left -->
  <g fill="#94a3b8" opacity="0.08">
    {dots}
  </g>

  <!-- Left column: Editorial Typography -->
  <rect x="64" y="64" width="44" height="4" rx="2" fill="url(#accent-line)"/>
  <text x="122" y="71" font-family="{MONO}" font-size="14" font-weight="600" letter-spacing="0.14em" fill="#94a3b8">NIJHO.LT</text>

  <text x="64" y="190" font-family="{SANS}" font-size="50" font-weight="800" letter-spacing="-0.02em" fill="#f8fafc">Making automatic</text>
  <text x="64" y="254" font-family="{SANS}" font-size="50" font-weight="800" letter-spacing="-0.02em"><tspan fill="{TEAL}">skill learning</tspan></text>
  <text x="64" y="318" font-family="{SANS}" font-size="50" font-weight="800" letter-spacing="-0.02em" fill="#f8fafc">actually useful</text>

  <text x="64" y="376" font-family="{SANS}" font-size="19.5" fill="#94a3b8">Three choices I copied from Hermes Agent,</text>
  <text x="64" y="406" font-family="{SANS}" font-size="19.5" fill="#94a3b8">and what they did to my agent's skill library.</text>

  <!-- Bottom-left key metrics strip -->
  <g transform="translate(64, 488)">
{chr(10).join(metric_parts)}
  </g>

  <!-- Right column: learner before and after -->
{before}

{transition()}

{after}
</svg>
"""


def find_rsvg() -> list[str]:
    if rsvg := shutil.which("rsvg-convert"):
        return [rsvg]
    if store := sorted(glob.glob("/nix/store/*librsvg*/bin/rsvg-convert"), key=lambda path: path.split("-", 1)[1]):
        return [store[-1]]
    if nix := shutil.which("nix"):
        return [nix, "run", "nixpkgs#librsvg", "--"]
    raise RuntimeError("rsvg-convert (librsvg) not found on PATH or in /nix/store, and nix is unavailable")


def render_png(svg_path: Path, png_path: Path) -> None:
    cmd = [*find_rsvg(), "-w", "2400", "-h", "1260", str(svg_path), "-o", str(png_path)]
    subprocess.run(cmd, check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate social-card.svg and ../featured.png.")
    parser.add_argument("--svg-only", action="store_true", help="Write social-card.svg without rasterizing PNG.")
    args = parser.parse_args()

    SVG_PATH.write_text(build_svg(), encoding="utf-8")
    print(f"Wrote {SVG_PATH}")
    if not args.svg_only:
        render_png(SVG_PATH, PNG_PATH)
        print(f"Wrote {PNG_PATH}")


if __name__ == "__main__":
    main()
