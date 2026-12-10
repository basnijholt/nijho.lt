#!/usr/bin/env python3
"""Generate the social / OpenGraph preview card for this post.

Writes `social-card.svg` next to this script and rasterizes `../featured.png`
(2400x1260) via `rsvg-convert` (librsvg).

The SVG filename intentionally omits "featured" so Hugo's
`(.Resources.ByType "image").GetMatch "*featured*"` always resolves to
`featured.png`.

The two cards mirror the imperative and declarative snippets in `../index.md`,
and the metrics mirror its numbers: 17 NixOS hosts in basnijholt/dotfiles
(`configs/nixos/hosts/`, e89ade4), nixpkgs unstable's 121,282 projects on
Repology (2026-12-09, see `../plots.js`), and the seven-line `sfu-us` host entry
from basnijholt/dotfiles#241.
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

# Orange = imperative commands, teal = declarative config, gold = the halo.
TEAL, TEAL_DEEP, TEAL_SOFT = "#2dd4bf", "#0f766e", "#99f6e4"
ORANGE, ORANGE_DEEP, ORANGE_SOFT = "#fb923c", "#ea580c", "#fed7aa"
GOLD = "#fcd34d"
NIXOS_BLUE = "#7ebae4"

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
NIX_LOGO_HEIGHT = 58
# Placed after the rendered "Nix + AI:" (DejaVu Sans Bold 58px) and centered on its cap height.
TITLE_SIZE = 58
TITLE_1_Y = 214
NIX_LOGO_LEFT = 328
NIX_LOGO_CENTER_Y = TITLE_1_Y - 0.729 * TITLE_SIZE / 2

CARD_X = 620
CARD_W = 516
CARD_H = 222

# (title, badge, tone, tone_deep, prompt, lines, result)
IMPERATIVE = (
    "Agent on a normal distro",
    "IMPERATIVE",
    ORANGE,
    ORANGE_DEEP,
    "$",
    ["sudo apt install nginx", "sudo ufw allow 80", "sudo systemctl enable --now nginx"],
    "The machine is the sum of every command.",
)
DECLARATIVE = (
    "Agent on NixOS",
    "DECLARATIVE",
    TEAL,
    TEAL_DEEP,
    "+",
    ["services.nginx.enable = true;", "networking.firewall.allowedTCPPorts = [ 80 ];"],
    "Remove the lines, and nginx is gone.",
)

# (value, label, card width)
METRICS: list[tuple[str, str, int]] = [
    ("17 hosts", "NixOS, all in Git", 160),
    ("121k", "projects in nixpkgs", 166),
    ("7 lines", "for a new server", 160),
]
METRIC_GAP = 10


def code_card(*, y: int, spec: tuple, clip_id: str) -> str:
    title, badge, tone, tone_deep, prompt, lines, result = spec
    badge_w = 16 + len(badge) * 9
    badge_x = CARD_X + CARD_W - 24 - badge_w
    parts = [
        f'  <clipPath id="{clip_id}"><rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{CARD_H}" rx="14"/></clipPath>',
        f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{CARD_H}" rx="14" fill="#151d29"/>',
        f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{CARD_H}" rx="14" fill="{tone}" fill-opacity="0.05"/>',
        f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="4" fill="{tone}" clip-path="url(#{clip_id})"/>',
        f'  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{CARD_H}" rx="14" fill="none" '
        f'stroke="{tone}" stroke-opacity="0.45" stroke-width="1.5"/>',
        f'  <text x="{CARD_X + 24}" y="{y + 44}" font-family="{SANS}" font-size="22" font-weight="700" fill="{tone}">{escape(title)}</text>',
        f'  <rect x="{badge_x}" y="{y + 24}" width="{badge_w}" height="26" rx="13" fill="{tone_deep}" '
        f'fill-opacity="0.35" stroke="{tone}" stroke-opacity="0.6" stroke-width="1"/>',
        f'  <text x="{badge_x + badge_w / 2:.1f}" y="{y + 42}" text-anchor="middle" font-family="{MONO}" font-size="12" '
        f'font-weight="700" letter-spacing="0.12em" fill="{tone}">{escape(badge)}</text>',
        f'  <rect x="{CARD_X + 24}" y="{y + 66}" width="{CARD_W - 48}" height="{24 + 28 * len(lines)}" rx="8" '
        f'fill="#0b1120" stroke="#263244" stroke-width="1"/>',
    ]
    for i, line in enumerate(lines):
        base = y + 96 + 28 * i
        parts.append(
            f'  <text x="{CARD_X + 40}" y="{base}" font-family="{MONO}" font-size="15.5" fill="{tone}" '
            f'xml:space="preserve">{escape(prompt)} <tspan fill="#e2e8f0">{escape(line)}</tspan></text>'
        )
    box_bottom = y + 66 + 24 + 28 * len(lines)
    footer_y = (box_bottom + y + CARD_H) / 2 + 6
    parts.append(
        f'  <text x="{CARD_X + 24}" y="{footer_y:.0f}" font-family="{SANS}" font-size="16" fill="#cbd5e1">'
        f'{escape(result)}</text>'
    )
    return "\n".join(parts)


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
    cx = tx + NIX_VIEWBOX_CENTER * scale
    halo_y = NIX_LOGO_CENTER_Y - NIX_LOGO_HEIGHT / 2 - 9
    halo = (
        f'  <ellipse cx="{cx:.1f}" cy="{halo_y:.1f}" rx="25" ry="6.5" fill="none" stroke="{GOLD}" '
        f'stroke-width="9" stroke-opacity="0.18"/>\n'
        f'  <ellipse cx="{cx:.1f}" cy="{halo_y:.1f}" rx="25" ry="6.5" fill="none" stroke="{GOLD}" stroke-width="3.5"/>'
    )
    return f'  <use href="#nix-snowflake" transform="translate({tx:.2f} {ty:.2f}) scale({scale:.5f})"/>\n{halo}'


def build_svg() -> str:
    dots = "".join(f'<circle cx="{cx}" cy="{cy}" r="1.4"/>' for cx in range(44, 600, 36) for cy in range(44, 600, 36))
    top_y, bottom_y = 64, 344
    imperative = code_card(y=top_y, spec=IMPERATIVE, clip_id="clip-imperative")
    declarative = code_card(y=bottom_y, spec=DECLARATIVE, clip_id="clip-declarative")
    mid_y = (top_y + CARD_H + bottom_y) / 2
    arrow_x = CARD_X + CARD_W / 2
    divider = "\n".join(
        [
            f'  <line x1="{arrow_x}" y1="{top_y + CARD_H + 4}" x2="{arrow_x}" y2="{bottom_y - 14}" stroke="{TEAL}" stroke-width="2.5"/>',
            f'  <polygon points="{arrow_x - 8},{bottom_y - 16} {arrow_x + 8},{bottom_y - 16} {arrow_x},{bottom_y - 3}" fill="{TEAL}"/>',
            f'  <rect x="{arrow_x + 18}" y="{mid_y - 14}" width="200" height="28" rx="14" fill="#0f2826" stroke="{TEAL}" stroke-width="1.3"/>',
            f'  <text x="{arrow_x + 118}" y="{mid_y + 5}" text-anchor="middle" font-family="{SANS}" font-size="13" '
            f'font-weight="700" fill="#f1f5f9">Same nginx, as a diff</text>',
        ]
    )

    metric_parts: list[str] = []
    mx = 0
    for value, label, width in METRICS:
        metric_parts.append(
            f'    <rect x="{mx}" y="0" width="{width}" height="80" rx="10" fill="#151d29" stroke="#263244" stroke-width="1.2"/>'
        )
        metric_parts.append(
            f'    <text x="{mx + 16}" y="35" font-family="{SANS}" font-size="20" font-weight="800" fill="#f8fafc">{escape(value)}</text>'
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
    <radialGradient id="glow-orange" cx="76%" cy="22%" r="42%">
      <stop offset="0%" stop-color="{ORANGE}" stop-opacity="0.11"/>
      <stop offset="100%" stop-color="{ORANGE}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-teal" cx="78%" cy="80%" r="42%">
      <stop offset="0%" stop-color="{TEAL}" stop-opacity="0.13"/>
      <stop offset="100%" stop-color="{TEAL}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-left" cx="22%" cy="30%" r="36%">
      <stop offset="0%" stop-color="{GOLD}" stop-opacity="0.07"/>
      <stop offset="100%" stop-color="{GOLD}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="accent-line" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="{NIXOS_BLUE}"/>
      <stop offset="100%" stop-color="{GOLD}"/>
    </linearGradient>
{nix_snowflake_defs()}
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow-left)"/>
  <rect width="1200" height="630" fill="url(#glow-orange)"/>
  <rect width="1200" height="630" fill="url(#glow-teal)"/>

  <g fill="#94a3b8" opacity="0.08">
    {dots}
  </g>

  <rect x="64" y="64" width="44" height="4" rx="2" fill="url(#accent-line)"/>
  <text x="122" y="71" font-family="{MONO}" font-size="14" font-weight="600" letter-spacing="0.14em" fill="#94a3b8">NIJHO.LT</text>

  <text x="64" y="{TITLE_1_Y}" font-family="{SANS}" font-size="{TITLE_SIZE}" font-weight="800" letter-spacing="-0.02em" fill="#f8fafc" xml:space="preserve"><tspan fill="{NIXOS_BLUE}">Nix</tspan> + AI:</text>
{nix_logo()}
  <text x="64" y="{TITLE_1_Y + 70}" font-family="{SANS}" font-size="{TITLE_SIZE}" font-weight="800" letter-spacing="-0.02em" fill="{GOLD}">A heavenly match</text>

  <text x="64" y="350" font-family="{SANS}" font-size="20" fill="#94a3b8">Everything an AI agent does to my machines</text>
  <text x="64" y="380" font-family="{SANS}" font-size="20" fill="#94a3b8">is a Git diff I can review, commit, or revert.</text>

  <g transform="translate(64, 486)">
{chr(10).join(metric_parts)}
  </g>

{imperative}

{divider}

{declarative}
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
