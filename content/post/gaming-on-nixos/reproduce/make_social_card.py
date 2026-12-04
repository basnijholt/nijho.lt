#!/usr/bin/env python3
"""Generate the social / OpenGraph preview card for this post.

Writes `social-card.svg` next to this script and rasterizes `../featured.png`
(2400x1260) via `rsvg-convert` (librsvg).

The SVG filename intentionally omits "featured" so Hugo's
`(.Resources.ByType "image").GetMatch "*featured*"` always resolves to
`featured.png`.

Facts mirror `../index.md` and the `modeLifecycle` plot in `../plots.js`
(basnijholt/dotfiles at 1838764a207315658ed950b0bd89a80cbbac5373).
Layout widths were checked against DejaVu Sans Bold and JetBrains Mono Bold
metrics, so no text clips even where a real bold face replaces synthetic bold.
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

# Palette from plots.js (dark theme): teal = normal AI mode, orange = gaming mode.
TEAL, TEAL_DEEP, TEAL_SOFT = "#2dd4bf", "#0f766e", "#99f6e4"
ORANGE, ORANGE_DEEP, ORANGE_SOFT = "#fb923c", "#ea580c", "#fed7aa"

# Official NixOS snowflake from NixOS/nixos-artwork `logo/nix-snowflake-colours.svg` (CC-BY 4.0).
# Lambda paths, layer transforms, 6-fold rotations, and gradients are copied verbatim:
# light lambdas at 0/60/-60/180 degrees, dark lambdas on top at 0/120/-120 degrees.
NIX_LAMBDA_LIGHT_D = (
    "m 309.54892,-710.38827 122.19683,211.67512 -56.15706,0.5268 -32.6236,-56.8692 -32.85645,56.5653 "
    "-27.90237,-0.011 -14.29086,-24.6896 46.81047,-80.4901 -33.22946,-57.8257 z"
)
NIX_LAMBDA_DARK_D = (
    "m 309.54892,-710.38827 122.19683,211.67512 -56.15706,0.5268 -32.6236,-56.8692 -32.85645,56.5653 "
    "-27.90237,-0.011 -14.29086,-24.6896 46.81047,-80.4901 -33.22946,-57.8256 z"
)
NIX_LIGHT_ROTATIONS = [
    "",
    "rotate(60,407.11155,-715.78724)",
    "rotate(-60,407.31177,-715.70016)",
    "rotate(180,407.41868,-715.7565)",
]
NIX_DARK_ROTATIONS = ["", "rotate(120,407.33916,-716.08356)", "rotate(-120,407.28823,-715.86995)"]
# In the logo's own 501.56 x 501.56 viewBox the artwork spans y 33..468.5 (435.5 tall), centered at 250.78.
NIX_VIEWBOX_CENTER = 501.56250 / 2
NIX_ART_HEIGHT = 435.5
NIX_LOGO_HEIGHT = 54
# Placed 16px after the rendered "with NixOS" (DejaVu Sans, ends at x=350.5) and centered on
# the headline cap height (baseline 318, cap height 0.729em at 54px). Retune if the fonts change.
NIX_LOGO_LEFT = 366.5
NIX_LOGO_CENTER_Y = 318 - 0.729 * 54 / 2
NIXOS_BLUE = "#7ebae4"

CARD_X = 620
CARD_W = 512
CARD_H = 196
KEY_X = CARD_X + 26
VAL_X = CARD_X + 130

# Each value is a list of (text, is_code) segments; code segments render in monospace.
NORMAL_ROWS: list[tuple[str, list[tuple[str, bool]]]] = [
    ("DISPLAY", [("Office monitor", False)]),
    ("SERVICES", [("llama.cpp", True), (" & ", False), ("vLLM", True), (" via ", False), ("llama-swap", True)]),
    ("GPUS", [("Both capped at 270 W (\u221223%)", False)]),
    ("CPU", [("Power saving", False)]),
]

GAMING_ROWS: list[tuple[str, list[tuple[str, bool]]]] = [
    ("DISPLAY", [("4K HDMI dummy plug, scale 1", False)]),
    ("SERVICES", [("llama-swap", True), (" paused, deploys blocked", False)]),
    ("GPUS", [("GPU 0 at 350 W, GPU 1 stays 270 W", False)]),
    ("CPU", [("Performance", False)]),
]

# (value, label, label_is_code, card width)
METRICS: list[tuple[str, str, bool, int]] = [
    ("270 \u2192 350 W", "GPU 0 power limit", False, 176),
    ("4K", "HDMI dummy plug", False, 154),
    ("1 command", "gaming-mode on/off", True, 164),
]
METRIC_GAP = 10


def mode_card(
    *,
    y: int,
    title: str,
    badge: str,
    tone: str,
    tone_deep: str,
    tone_soft: str,
    rows: list[tuple[str, list[tuple[str, bool]]]],
    clip_id: str,
    value_fill: str,
) -> str:
    badge_w = 124
    badge_x = CARD_X + CARD_W - 22 - badge_w
    parts = [
        f'  <clipPath id="{clip_id}"><rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{CARD_H}" rx="14"/></clipPath>',
        f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{CARD_H}" rx="14" fill="#151d29"/>',
        f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{CARD_H}" rx="14" fill="{tone}" fill-opacity="0.05"/>',
        f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="4" fill="{tone}" clip-path="url(#{clip_id})"/>',
        (
            f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{CARD_H}" rx="14" fill="none" '
            f'stroke="{tone}" stroke-opacity="0.45" stroke-width="1.5"/>'
        ),
        (
            f'  <text x="{CARD_X + 26}" y="{y + 44}" font-family="{SANS}" font-size="19" font-weight="800" '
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
            f'  <line x1="{CARD_X + 26}" y1="{y + 66}" x2="{CARD_X + CARD_W - 26}" y2="{y + 66}" '
            f'stroke="#334155" stroke-opacity="0.8" stroke-width="1"/>'
        ),
    ]
    for idx, (key, segments) in enumerate(rows):
        base = y + 96 + idx * 28
        parts.append(
            f'  <text x="{KEY_X}" y="{base}" font-family="{MONO}" font-size="11" font-weight="700" '
            f'letter-spacing="0.08em" fill="#64748b">{key}</text>'
        )
        spans = "".join(
            f'<tspan font-family="{MONO}" font-size="14" fill="{value_fill}">{escape(text)}</tspan>'
            if is_code
            else f"<tspan>{escape(text)}</tspan>"
            for text, is_code in segments
        )
        parts.append(
            f'  <text x="{VAL_X}" y="{base}" font-family="{SANS}" font-size="15" fill="#e2e8f0" '
            f'xml:space="preserve">{spans}</text>'
        )
    return "\n".join(parts)


def transition_pill(*, x: int, y: int, width: int, label: str, cmd: str, tone: str, fill: str) -> str:
    return "\n".join(
        [
            f'  <rect x="{x}" y="{y}" width="{width}" height="28" rx="14" fill="{fill}" stroke="{tone}" stroke-width="1.3"/>',
            (
                f'  <text x="{x + width / 2:.1f}" y="{y + 18.5}" text-anchor="middle" font-family="{SANS}" font-size="13" font-weight="700" '
                f'fill="#f1f5f9" xml:space="preserve">{escape(label)} \u2192 '
                f'<tspan font-family="{MONO}" font-size="12.5" font-weight="700" fill="{tone}">{escape(cmd)}</tspan></text>'
            ),
        ]
    )


def lambda_uses(href: str, rotations: list[str]) -> list[str]:
    return [f'<use href="{href}" transform="{rot}"/>' if rot else f'<use href="{href}"/>' for rot in rotations]


def nix_snowflake_defs() -> str:
    """Return the official snowflake as a reusable `#nix-snowflake` symbol in its own viewBox units."""
    light = "".join(lambda_uses("#nix-lambda-light", NIX_LIGHT_ROTATIONS))
    dark = "".join(lambda_uses("#nix-lambda-dark", NIX_DARK_ROTATIONS))
    return f"""    <linearGradient id="nix-light" gradientUnits="userSpaceOnUse" gradientTransform="translate(70.650339,-1055.1511)"
        x1="200.59668" y1="351.41116" x2="290.08701" y2="506.18814">
      <stop offset="0" stop-color="#699ad7"/>
      <stop offset="0.24345198" stop-color="#7eb1dd"/>
      <stop offset="1" stop-color="#7ebae4"/>
    </linearGradient>
    <linearGradient id="nix-dark" gradientUnits="userSpaceOnUse" gradientTransform="translate(864.69589,-1491.3405)"
        x1="-584.19934" y1="782.33563" x2="-496.29703" y2="937.71399">
      <stop offset="0" stop-color="#415e9a"/>
      <stop offset="0.23168644" stop-color="#4a6baf"/>
      <stop offset="1" stop-color="#5277c3"/>
    </linearGradient>
    <path id="nix-lambda-light" d="{NIX_LAMBDA_LIGHT_D}" fill="url(#nix-light)" fill-rule="evenodd"/>
    <path id="nix-lambda-dark" d="{NIX_LAMBDA_DARK_D}" fill="url(#nix-dark)" fill-rule="evenodd"/>
    <g id="nix-snowflake">
      <g transform="translate(-156.41121,933.30685)">
        <g transform="matrix(0.99994059,0,0,0.99994059,-0.06321798,33.188377)">
          {light}
          {dark}
        </g>
      </g>
    </g>"""


def nix_logo() -> str:
    scale = NIX_LOGO_HEIGHT / NIX_ART_HEIGHT
    tx = NIX_LOGO_LEFT
    ty = NIX_LOGO_CENTER_Y - NIX_VIEWBOX_CENTER * scale
    return f'  <use href="#nix-snowflake" transform="translate({tx:.2f} {ty:.2f}) scale({scale:.5f})"/>'


def build_svg() -> str:
    dots = "".join(f'<circle cx="{cx}" cy="{cy}" r="1.4"/>' for cx in range(44, 600, 36) for cy in range(44, 600, 36))

    top_y, bottom_y = 60, 374
    normal = mode_card(
        y=top_y,
        title="Normal AI mode",
        badge="MOST DAYS",
        tone=TEAL,
        tone_deep=TEAL_DEEP,
        tone_soft=TEAL_SOFT,
        rows=NORMAL_ROWS,
        clip_id="clip-normal",
        value_fill=TEAL_SOFT,
    )
    gaming = mode_card(
        y=bottom_y,
        title="Gaming mode",
        badge="GAME NIGHT",
        tone=ORANGE,
        tone_deep=ORANGE_DEEP,
        tone_soft=ORANGE_SOFT,
        rows=GAMING_ROWS,
        clip_id="clip-gaming",
        value_fill=ORANGE_SOFT,
    )

    # Lifecycle loop between the cards: start goes down (orange), quit/crash comes back up (teal).
    gap_top, gap_bottom = top_y + CARD_H, bottom_y
    down_x, up_x = 664, 1088
    loop = "\n".join(
        [
            f'  <line x1="{down_x}" y1="{gap_top + 2}" x2="{down_x}" y2="{gap_bottom - 12}" stroke="{ORANGE}" stroke-width="2.5"/>',
            f'  <polygon points="{down_x - 8},{gap_bottom - 14} {down_x + 8},{gap_bottom - 14} {down_x},{gap_bottom - 1}" fill="{ORANGE}"/>',
            f'  <line x1="{up_x}" y1="{gap_bottom - 2}" x2="{up_x}" y2="{gap_top + 12}" stroke="{TEAL}" stroke-width="2.5"/>',
            f'  <polygon points="{up_x - 8},{gap_top + 14} {up_x + 8},{gap_top + 14} {up_x},{gap_top + 1}" fill="{TEAL}"/>',
            transition_pill(
                x=down_x + 18,
                y=gap_top + 26,
                width=316,
                label="Moonlight: Start App",
                cmd="gaming-mode on",
                tone=ORANGE,
                fill="#2a1a10",
            ),
            transition_pill(
                x=up_x - 18 - 300,
                y=gap_top + 64,
                width=300,
                label="Quit App or crash",
                cmd="gaming-mode off",
                tone=TEAL,
                fill="#0f2826",
            ),
        ]
    )

    metric_parts: list[str] = []
    mx = 0
    for value, label, label_is_code, width in METRICS:
        metric_parts.append(
            f'    <rect x="{mx}" y="0" width="{width}" height="80" rx="10" fill="#151d29" stroke="#263244" stroke-width="1.2"/>'
        )
        metric_parts.append(
            f'    <text x="{mx + 16}" y="35" font-family="{SANS}" font-size="20" font-weight="800" '
            f'fill="#f8fafc">{escape(value)}</text>'
        )
        label_font = f'font-family="{MONO}" font-size="12"' if label_is_code else f'font-family="{SANS}" font-size="13"'
        metric_parts.append(f'    <text x="{mx + 16}" y="59" {label_font} fill="#94a3b8">{escape(label)}</text>')
        mx += width + METRIC_GAP

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1120"/>
      <stop offset="55%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <radialGradient id="glow-teal" cx="76%" cy="22%" r="42%">
      <stop offset="0%" stop-color="{TEAL}" stop-opacity="0.13"/>
      <stop offset="100%" stop-color="{TEAL}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-orange" cx="78%" cy="80%" r="42%">
      <stop offset="0%" stop-color="{ORANGE}" stop-opacity="0.13"/>
      <stop offset="100%" stop-color="{ORANGE}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-left" cx="12%" cy="40%" r="36%">
      <stop offset="0%" stop-color="{TEAL_DEEP}" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="{TEAL_DEEP}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="accent-line" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="{TEAL}"/>
      <stop offset="100%" stop-color="{ORANGE}"/>
    </linearGradient>
{nix_snowflake_defs()}
  </defs>

  <!-- Background & ambient glows -->
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow-left)"/>
  <rect width="1200" height="630" fill="url(#glow-teal)"/>
  <rect width="1200" height="630" fill="url(#glow-orange)"/>

  <!-- Subtle dot grid on left -->
  <g fill="#94a3b8" opacity="0.08">
    {dots}
  </g>

  <!-- Left column: Editorial Typography -->
  <rect x="64" y="64" width="44" height="4" rx="2" fill="url(#accent-line)"/>
  <text x="122" y="71" font-family="{MONO}" font-size="14" font-weight="600" letter-spacing="0.14em" fill="#94a3b8">NIJHO.LT</text>

  <text x="64" y="190" font-family="{SANS}" font-size="54" font-weight="800" letter-spacing="-0.02em" fill="#f8fafc">Gaming on Linux:</text>
  <text x="64" y="254" font-family="{SANS}" font-size="54" font-weight="800" letter-spacing="-0.02em" fill="{ORANGE}">hardmode</text>
  <text x="64" y="318" font-family="{SANS}" font-size="54" font-weight="800" letter-spacing="-0.02em" fill="#f8fafc" xml:space="preserve">with <tspan fill="{NIXOS_BLUE}">NixOS</tspan></text>
{nix_logo()}

  <text x="64" y="376" font-family="{SANS}" font-size="20" fill="#94a3b8">My dual-RTX-3090 AI server switches into a</text>
  <text x="64" y="406" font-family="{SANS}" font-size="20" fill="#94a3b8">Sunshine and Moonlight gaming PC on demand.</text>

  <!-- Bottom-left key metrics strip -->
  <g transform="translate(64, 490)">
{chr(10).join(metric_parts)}
  </g>

  <!-- Right column: the two modes of the office PC -->
{normal}

{loop}

{gaming}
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
