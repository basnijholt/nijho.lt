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
import shutil
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
SVG_PATH = HERE / "social-card.svg"
PNG_PATH = HERE.parent / "featured.png"

# Exact o200k_base per-function counts from tools-demo.js (commits df7f97a04 -> 154614019).
BEFORE_ROWS: list[tuple[str, list[int]]] = [
    ("read", [204, 129, 129, 254, 141, 146, 167, 150, 219, 332]),
    ("read", [87, 251, 116, 118, 118, 120, 114, 172, 177, 142, 214]),
    ("write", [200, 124, 167, 144, 203, 227, 205]),
    ("write", [155, 170, 152, 126, 129, 161, 158]),
    ("write", [264, 243, 163, 216]),
]

AFTER_READS: list[tuple[str, int]] = [
    ("github_read_issues_prs", 442),
    ("github_read_repo", 364),
]

AFTER_WRITES: list[tuple[str, int]] = [
    ("github_write_pr", 310),
    ("github_write_repo", 301),
    ("github_write_issues", 244),
]

TRACK_X = 650
TRACK_W = 456
TILE_GAP = 3.0


def build_svg() -> str:
    row_max_tok = sum(BEFORE_ROWS[0][1])
    usable_w = TRACK_W - (len(BEFORE_ROWS[0][1]) - 1) * TILE_GAP
    px_per_tok = usable_w / row_max_tok

    # Subtle dot grid behind the left editorial column
    dots = "".join(
        f'<circle cx="{cx}" cy="{cy}" r="1.4"/>'
        for cx in range(44, 600, 36)
        for cy in range(44, 600, 36)
    )

    # Before card proportional blocks (39 GitHub functions)
    before_parts: list[str] = []
    for row_idx, (kind, toks) in enumerate(BEFORE_ROWS):
        y = 132 + row_idx * 27
        before_parts.append(
            f'  <rect x="{TRACK_X}" y="{y}" width="{TRACK_W}" height="20" rx="4" fill="#1e293b" opacity="0.7"/>'
        )
        fill = "#3b82f6" if kind == "read" else "#f59e0b"
        stroke = "#60a5fa" if kind == "read" else "#fbbf24"
        x = float(TRACK_X)
        for tok in toks:
            w = tok * px_per_tok
            before_parts.append(
                f'    <rect x="{x:.1f}" y="{y + 1}" width="{w:.1f}" height="18" rx="3" '
                f'fill="{fill}" fill-opacity="0.34" stroke="{stroke}" stroke-opacity="0.72" stroke-width="1"/>'
            )
            x += w + TILE_GAP

    # After card proportional bars (5 read/write action= tools on the exact same token scale)
    after_parts: list[str] = []

    def add_after_row(y: int, name: str, tok: int, is_read: bool) -> None:
        w = tok * px_per_tok
        fill = "#3b82f6" if is_read else "#22c55e"
        fill_op = "0.45" if is_read else "0.42"
        stroke = "#60a5fa" if is_read else "#4ade80"
        text_fill = "#dbeafe" if is_read else "#dcfce7"
        after_parts.append(
            f'  <rect x="{TRACK_X}" y="{y}" width="{TRACK_W}" height="21" rx="4" fill="#1e293b" opacity="0.65"/>'
        )
        after_parts.append(
            f'    <rect x="{TRACK_X}" y="{y + 1}" width="{w:.1f}" height="19" rx="3.5" '
            f'fill="{fill}" fill-opacity="{fill_op}" stroke="{stroke}" stroke-width="1.2"/>'
        )
        after_parts.append(
            f'    <text x="766" y="{y + 14.5:.1f}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" '
            f'font-size="12.5" font-weight="600" fill="{text_fill}">{name}</text>'
        )
        after_parts.append(
            f'    <text x="1100" y="{y + 14.5:.1f}" text-anchor="end" font-family="system-ui, -apple-system, sans-serif" '
            f'font-size="11.5" fill="#94a3b8">{tok} tok</text>'
        )

    for idx, (name, tok) in enumerate(AFTER_READS):
        add_after_row(408 + idx * 27, name, tok, is_read=True)

    after_parts.append(
        '    <line x1="650" y1="471" x2="1106" y2="471" stroke="#f87171" stroke-width="1.6" stroke-dasharray="6 4"/>'
    )
    after_parts.append('    <rect x="790" y="460" width="176" height="21" rx="4" fill="#151d29"/>')
    after_parts.append(
        '    <text x="878" y="474.5" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" '
        'font-size="10.5" font-weight="700" letter-spacing="0.08em" fill="#f87171">PERMISSION BOUNDARY</text>'
    )

    for idx, (name, tok) in enumerate(AFTER_WRITES):
        add_after_row(486 + idx * 27, name, tok, is_read=False)

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1018"/>
      <stop offset="55%" stop-color="#101826"/>
      <stop offset="100%" stop-color="#0d1522"/>
    </linearGradient>
    <radialGradient id="glow-blue" cx="76%" cy="24%" r="42%">
      <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-green" cx="78%" cy="78%" r="42%">
      <stop offset="0%" stop-color="#22c55e" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#22c55e" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="accent-line" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#60a5fa"/>
      <stop offset="100%" stop-color="#4ade80"/>
    </linearGradient>
  </defs>

  <!-- Background & ambient glows -->
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow-blue)"/>
  <rect width="1200" height="630" fill="url(#glow-green)"/>

  <!-- Subtle dot grid on left -->
  <g fill="#94a3b8" opacity="0.08">
    {dots}
  </g>

  <!-- Left column: Editorial Typography -->
  <rect x="64" y="64" width="44" height="4" rx="2" fill="url(#accent-line)"/>
  <text x="122" y="71" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="600" letter-spacing="0.14em" fill="#94a3b8">NIJHO.LT</text>

  <text x="64" y="158" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="48" font-weight="800" letter-spacing="-0.02em" fill="#f8fafc">Designing functions</text>
  <text x="64" y="216" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="48" font-weight="800" letter-spacing="-0.02em" fill="#f8fafc"><tspan fill="#60a5fa">for AI</tspan> isn't the same</text>
  <text x="64" y="274" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="48" font-weight="800" letter-spacing="-0.02em" fill="#f8fafc">as designing them</text>
  <text x="64" y="332" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="48" font-weight="800" letter-spacing="-0.02em" fill="#f8fafc">for humans</text>

  <text x="64" y="390" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="20" fill="#94a3b8">Group related actions, split reads from writes,</text>
  <text x="64" y="420" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="20" fill="#94a3b8">and test schemas on small local models.</text>

  <!-- Bottom-left key metrics strip -->
  <g transform="translate(64, 488)">
    <rect x="0" y="0" width="150" height="78" rx="10" fill="#151d29" stroke="#263244" stroke-width="1.2"/>
    <text x="18" y="34" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="800" fill="#f8fafc">729 → 298</text>
    <text x="18" y="58" font-family="system-ui, -apple-system, sans-serif" font-size="13" fill="#94a3b8">default functions</text>

    <rect x="166" y="0" width="150" height="78" rx="10" fill="#151d29" stroke="#263244" stroke-width="1.2"/>
    <text x="184" y="34" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="800" fill="#4ade80">-50%</text>
    <text x="184" y="58" font-family="system-ui, -apple-system, sans-serif" font-size="13" fill="#94a3b8">schema tokens</text>

    <rect x="332" y="0" width="158" height="78" rx="10" fill="#151d29" stroke="#263244" stroke-width="1.2"/>
    <text x="350" y="34" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="800" fill="#60a5fa">93 / 100</text>
    <text x="350" y="58" font-family="system-ui, -apple-system, sans-serif" font-size="13" fill="#94a3b8">accuracy matched</text>
  </g>

  <!-- Right column: Before -> After GitHub visual (true proportional scale) -->
  <!-- BEFORE card -->
  <rect x="626" y="62" width="504" height="226" rx="14" fill="#151d29" stroke="#334155" stroke-width="1.5"/>
  <text x="650" y="95" font-family="system-ui, -apple-system, sans-serif" font-size="14.5" font-weight="700" fill="#e2e8f0">Before: 1 function per REST endpoint</text>
  <rect x="944" y="76" width="162" height="26" rx="13" fill="#ef4444" fill-opacity="0.18" stroke="#f87171" stroke-opacity="0.5"/>
  <text x="1025" y="93.5" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700" fill="#fca5a5">39 fns · 6,670 tok</text>
  <text x="650" y="117" font-family="system-ui, -apple-system, sans-serif" font-size="12" fill="#94a3b8">Each block is one GitHub function, drawn to token scale</text>
{chr(10).join(before_parts)}

  <!-- Transition arrow + pill -->
  <line x1="878" y1="288" x2="878" y2="338" stroke="#4ade80" stroke-width="2.5"/>
  <polygon points="870,332 886,332 878,345" fill="#4ade80"/>
  <rect x="736" y="297" width="284" height="28" rx="14" fill="#0f291e" stroke="#4ade80" stroke-width="1.3"/>
  <text x="878" y="315.5" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700" fill="#86efac">Same 39 actions · 75% fewer tokens</text>

  <!-- AFTER card -->
  <rect x="626" y="348" width="504" height="236" rx="14" fill="#151d29" stroke="#22c55e" stroke-opacity="0.65" stroke-width="1.6"/>
  <text x="650" y="381" font-family="system-ui, -apple-system, sans-serif" font-size="14.5" font-weight="700" fill="#f8fafc">After: 5 read/write action= tools</text>
  <rect x="950" y="362" width="156" height="26" rx="13" fill="#22c55e" fill-opacity="0.18" stroke="#4ade80" stroke-opacity="0.55"/>
  <text x="1028" y="379.5" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="700" fill="#86efac">5 fns · 1,658 tok</text>
{chr(10).join(after_parts)}
</svg>
"""


def render_png(svg_path: Path, png_path: Path) -> None:
    if rsvg := shutil.which("rsvg-convert"):
        cmd = [rsvg, "-w", "2400", "-h", "1260", str(svg_path), "-o", str(png_path)]
    elif nix := shutil.which("nix"):
        cmd = [nix, "run", "nixpkgs#librsvg", "--", "-w", "2400", "-h", "1260", str(svg_path), "-o", str(png_path)]
    else:
        raise RuntimeError("rsvg-convert (librsvg) not found on PATH and nix is unavailable")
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
