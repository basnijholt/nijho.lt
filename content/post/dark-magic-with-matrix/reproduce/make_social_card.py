#!/usr/bin/env python3
"""Generate the social / OpenGraph preview card for this post.

Writes `social-card.svg` next to this script and rasterizes `../featured.png`
(2400x1260) via `rsvg-convert` (librsvg).

The SVG filename intentionally omits "featured" so Hugo's
`(.Resources.ByType "image").GetMatch "*featured*"` always resolves to
`featured.png`.
"""

from __future__ import annotations

import argparse
import base64
import glob
import math
import shutil
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
SVG_PATH = HERE / "social-card.svg"
PNG_PATH = HERE.parent / "featured.png"
MINDROOM_PATH = HERE / "mindroom.png"  # rendered from assets/logo/logo-mark.svg in mindroom-ai/mindroom

SANS = "'Inter', 'DejaVu Sans', system-ui, sans-serif"
MONO = "'JetBrains Mono', 'JetBrainsMono Nerd Font', 'DejaVu Sans Mono', monospace"

VIOLET = "#a78bfa"
TEAL = "#2dd4bf"
GOLD = "#fcd34d"
TEXT = "#f8fafc"
MUTED = "#94a3b8"
PANEL = "#151d29"

# The message card spans both laptops, and the lines meet them in the middle.
CARD_X, CARD_W = 640, 496
LAPTOP_W = 224
LAPTOPS = ((CARD_X, 0.72), (CARD_X + CARD_W - LAPTOP_W, 0.46))


# The Matrix logo on a 24x24 grid, from Simple Icons (CC0).
MATRIX = (
    "M.632.55v22.9H2.28V24H0V0h2.28v.55zm7.043 7.26v1.157h.033a3.3 3.3 0 0 1 1.117-1.024c.433-.245.936-.3"
    "65 1.5-.365q.81.002 1.481.314c.448.208.785.582 1.02 1.108q.382-.562 1.034-.992.651-.43 1.546-.43.679"
    " 0 1.26.167c.388.11.716.286.993.53.276.245.489.559.646.951q.229.587.23 1.417v5.728h-2.349V11.52q0-.4"
    "3-.032-.812a1.8 1.8 0 0 0-.18-.66 1.1 1.1 0 0 0-.438-.448q-.292-.165-.785-.166-.498 0-.803.189a1.4 1"
    ".4 0 0 0-.48.499 2 2 0 0 0-.231.696 5.6 5.6 0 0 0-.06.785v4.768h-2.35v-4.8q.002-.38-.018-.752a2.1 2."
    "1 0 0 0-.143-.688 1.05 1.05 0 0 0-.415-.503c-.194-.125-.476-.19-.854-.19q-.168 0-.439.074c-.18.051-."
    "36.143-.53.282a1.64 1.64 0 0 0-.439.595q-.18.39-.18 1.02v4.966H5.46V7.81zm15.693 15.64V.55H21.72V0H2"
    "4v24h-2.28v-.55z"
)


def matrix_icon(x: float, y: float, size: float) -> str:
    return f'  <path d="{MATRIX}" transform="translate({x} {y}) scale({size / 24:.4f})" fill="{TEXT}"/>'


def mindroom_icon(x: float, y: float, size: float) -> str:
    data = base64.b64encode(MINDROOM_PATH.read_bytes()).decode()
    return f'  <image x="{x}" y="{y}" width="{size}" height="{size}" href="data:image/png;base64,{data}"/>'


def sparkle(cx: float, cy: float, r: float, color: str = GOLD) -> str:
    points = []
    for i in range(8):
        radius = r if i % 2 == 0 else r * 0.3
        angle = math.radians(45 * i - 90)
        points.append(f"{cx + radius * math.cos(angle):.1f},{cy + radius * math.sin(angle):.1f}")
    return f'  <polygon points="{" ".join(points)}" fill="{color}"/>'


def wand(x: float, y: float) -> str:
    """A small wand whose tip is at (x, y)."""
    return "\n".join(
        [
            f'  <g transform="translate({x} {y}) rotate(45)">',
            f'    <rect x="-5" y="0" width="10" height="66" rx="3" fill="#334155" stroke="{MUTED}" stroke-width="1.5"/>',
            f'    <rect x="-5" y="0" width="10" height="15" rx="3" fill="{TEXT}"/>',
            "  </g>",
            sparkle(x + 4, y - 6, 19),
            sparkle(x + 33, y + 6, 8),
            sparkle(x - 20, y - 24, 7),
        ]
    )


def laptop(x: float, y: float, progress: float) -> str:
    w, h, cx = LAPTOP_W, 146, x + LAPTOP_W / 2
    bar_x, bar_y, bar_w = x + 40, y + 82, w - 80
    tip_x, tip_y = bar_x + bar_w * progress, bar_y + 14
    cursor = "M0,0 L0,27 L6.5,21 L11,31 L16,29 L11.5,19 L20,19 Z"
    return f"""  <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{PANEL}" stroke="{TEAL}" stroke-opacity="0.55" stroke-width="2"/>
  <path d="M{x - 14},{y + h + 4} H{x + w + 14} L{x + w + 4},{y + h + 17} H{x - 4} Z" fill="#334155"/>
  <rect x="{x + 22}" y="{y + 26}" width="{w - 44}" height="{h - 50}" rx="8" fill="#0b1120" stroke="#334155"/>
  <g fill="#475569"><circle cx="{x + 36}" cy="{y + 39}" r="3.5"/><circle cx="{x + 48}" cy="{y + 39}" r="3.5"/><circle cx="{x + 60}" cy="{y + 39}" r="3.5"/></g>
  <text x="{cx}" y="{y + 68}" text-anchor="middle" font-family="{SANS}" font-size="15" fill="#cbd5e1">Installing update</text>
  <rect x="{bar_x}" y="{bar_y}" width="{bar_w}" height="10" rx="5" fill="#1e293b"/>
  <rect x="{bar_x}" y="{bar_y}" width="{bar_w * progress:.0f}" height="10" rx="5" fill="{TEAL}"/>
  <path d="{cursor}" transform="translate({tip_x:.0f} {tip_y})" fill="{TEXT}" stroke="#0b1120" stroke-width="2" stroke-linejoin="round"/>"""


def build_svg() -> str:
    dots = "".join(f'<circle cx="{cx}" cy="{cy}" r="1.4"/>' for cx in range(44, 600, 36) for cy in range(44, 600, 36))
    mid = CARD_X + CARD_W / 2
    card_y, card_h, pill_y, laptop_y = 92, 118, 276, 384
    lines = "\n".join(
        f'  <path d="M{mid},{pill_y + 22} V{pill_y + 48} Q{mid},{pill_y + 62} {mid + (-14 if x < mid - 200 else 14)},{pill_y + 62} '
        f'H{x + LAPTOP_W / 2 + (14 if x < mid - 200 else -14)} Q{x + LAPTOP_W / 2},{pill_y + 62} {x + LAPTOP_W / 2},{pill_y + 76} V{laptop_y - 8}" '
        f'fill="none" stroke="{VIOLET}" stroke-width="2.5"/>'
        for x, _ in LAPTOPS
    )
    laptops = "\n".join(laptop(x, laptop_y, progress) for x, progress in LAPTOPS)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1120"/>
      <stop offset="55%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <radialGradient id="glow-violet" cx="74%" cy="38%" r="46%">
      <stop offset="0%" stop-color="{VIOLET}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="{VIOLET}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="accent-line" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="{VIOLET}"/>
      <stop offset="100%" stop-color="{GOLD}"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow-violet)"/>
  <g fill="{MUTED}" opacity="0.08">
    {dots}
  </g>

  <rect x="64" y="64" width="44" height="4" rx="2" fill="url(#accent-line)"/>
  <text x="122" y="71" font-family="{MONO}" font-size="14" font-weight="600" letter-spacing="0.14em" fill="{MUTED}">NIJHO.LT</text>

  <text x="64" y="288" font-family="{SANS}" font-size="64" font-weight="800" letter-spacing="-0.02em" fill="{TEXT}">Dark magic</text>
  <text x="64" y="364" font-family="{SANS}" font-size="64" font-weight="800" letter-spacing="-0.02em" fill="{VIOLET}">with Matrix</text>
{wand(516, 236)}
  <g font-family="{SANS}" font-size="22" fill="{MUTED}">
    <text x="64" y="424">How I get a chat protocol to do</text>
    <text x="64" y="454">things it wasn't made for</text>
  </g>

{mindroom_icon(58, 500, 76)}
  <text x="146" y="548" font-family="{SANS}" font-size="28" font-weight="700" fill="{TEXT}">MindRoom</text>
  <line x1="318" y1="512" x2="318" y2="564" stroke="#334155" stroke-width="2"/>
{matrix_icon(342, 510, 56)}
  <text x="414" y="548" font-family="{SANS}" font-size="28" font-weight="700" fill="{TEXT}">Matrix</text>

  <rect x="{CARD_X}" y="{card_y}" width="{CARD_W}" height="{card_h}" rx="18" fill="{PANEL}" stroke="{VIOLET}" stroke-opacity="0.55" stroke-width="2"/>
  <circle cx="{CARD_X + 50}" cy="{card_y + card_h / 2}" r="24" fill="{VIOLET}"/>
  <text x="{CARD_X + 50}" y="{card_y + card_h / 2 + 8}" text-anchor="middle" font-family="{SANS}" font-size="22" font-weight="700" fill="#0b1120">B</text>
  <text x="{CARD_X + 92}" y="{card_y + 52}" font-family="{SANS}" font-size="16" font-weight="700" fill="{VIOLET}">Bas</text>
  <text x="{CARD_X + 92}" y="{card_y + 82}" font-family="{SANS}" font-size="20" fill="{TEXT}">Install the update on both laptops</text>

  <line x1="{mid}" y1="{card_y + card_h + 8}" x2="{mid}" y2="{pill_y - 22}" stroke="{VIOLET}" stroke-width="2.5"/>
{lines}
  <rect x="{mid - 78}" y="{pill_y - 22}" width="156" height="44" rx="22" fill="#0b1120" stroke="{VIOLET}" stroke-width="2.5"/>
  <text x="{mid}" y="{pill_y + 7}" text-anchor="middle" font-family="{SANS}" font-size="20" font-weight="700" fill="{TEXT}">Matrix</text>
{sparkle(mid + 98, pill_y - 18, 13)}
{sparkle(mid - 102, pill_y + 14, 9)}
{sparkle(mid + 122, pill_y + 10, 6)}

{laptops}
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


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate social-card.svg and ../featured.png.")
    parser.add_argument("--svg-only", action="store_true", help="Write social-card.svg without rasterizing PNG.")
    args = parser.parse_args()

    SVG_PATH.write_text(build_svg(), encoding="utf-8")
    print(f"Wrote {SVG_PATH}")
    if not args.svg_only:
        subprocess.run([*find_rsvg(), "-w", "2400", "-h", "1260", str(SVG_PATH), "-o", str(PNG_PATH)], check=True)
        print(f"Wrote {PNG_PATH}")


if __name__ == "__main__":
    main()
