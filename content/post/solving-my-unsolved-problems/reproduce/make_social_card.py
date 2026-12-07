#!/usr/bin/env python3
"""Generate the social / OpenGraph preview card for this post.

Writes `social-card.svg` next to this script and rasterizes `../featured.png`
(2400x1260) via `rsvg-convert` (librsvg).

The SVG filename intentionally omits "featured" so Hugo's
`(.Resources.ByType "image").GetMatch "*featured*"` always resolves to
`featured.png`.

Facts mirror `../index.md`; lab hues follow the mapping in `../plots.js`.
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

# Lab hues: orange = Anthropic, teal = OpenAI, blue = Google.
ORANGE, ORANGE_DEEP, ORANGE_SOFT = ANTHROPIC = ("#fb923c", "#ea580c", "#fed7aa")
TEAL, TEAL_DEEP, TEAL_SOFT = OPENAI = ("#2dd4bf", "#0f766e", "#99f6e4")
BLUE, BLUE_DEEP, BLUE_SOFT = GOOGLE = ("#60a5fa", "#2563eb", "#dbeafe")

CARD_X = 620
CARD_W = 512
CARD_CENTER = CARD_X + CARD_W // 2
KEY_X = CARD_X + 26
VAL_X = CARD_X + 106
CARD_RIGHT = CARD_X + CARD_W - 26
VAL_W = CARD_RIGHT - VAL_X

# (baseline offset, year, problem, outcome)
BACKLOG_ROWS = [
    (92, "2014", "Tethered-bead physics", "2 min"),
    (126, "2018", "Adaptive Rust backend", "almost in one shot"),
    (162, "2024", "pipefunc ragged arrays", "architecture"),
]

# (lab, models involved across the thread, palette, fill opacity)
LAB_CHIPS = [
    ("Anthropic", "Fable · Opus", ANTHROPIC, "0.14"),
    ("OpenAI", "Astra · Sol", OPENAI, "0.16"),
    ("Google", "Gemini 4 Neon", GOOGLE, "0.16"),
]

# (value, label, card width, value color)
METRICS = [
    ("116 runs", "5 models, 3 labs", 156, "#f8fafc"),
    ("6,211 → 1,292", "net prod lines", 192, TEAL),
    ("3 gates", "human check-ins", 146, BLUE),
]
METRIC_GAP = 10


def card_header(
    *,
    y: int,
    height: int,
    title: str,
    badge: str,
    palette: tuple[str, str, str],
    clip_id: str,
    border_opacity: str,
    badge_size: str,
    badge_spacing: str,
    divider_offset: int,
) -> str:
    tone, tone_deep, tone_soft = palette
    badge_w = 124
    badge_x = CARD_RIGHT - badge_w
    divider_y = y + divider_offset
    return f"""  <clipPath id="{clip_id}">
    <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{height}" rx="14"/>
  </clipPath>
  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{height}" rx="14" fill="#151d29"/>
  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{height}" rx="14" fill="{tone}" fill-opacity="0.04"/>
  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="4" fill="{tone}" clip-path="url(#{clip_id})"/>
  <rect x="{CARD_X}" y="{y}" width="{CARD_W}" height="{height}" rx="14" fill="none"
        stroke="{tone}" stroke-opacity="{border_opacity}" stroke-width="1.5"/>
  <text x="{KEY_X}" y="{y + 42}" font-family="{SANS}" font-size="19" font-weight="800"
        fill="{tone}">{escape(title)}</text>
  <rect x="{badge_x}" y="{y + 24}" width="{badge_w}" height="26" rx="13" fill="{tone_deep}"
        fill-opacity="0.22" stroke="{tone}" stroke-opacity="0.55"/>
  <text x="{badge_x + badge_w // 2}" y="{y + 41.5}" text-anchor="middle" font-family="{MONO}"
        font-size="{badge_size}" font-weight="700" letter-spacing="{badge_spacing}"
        fill="{tone_soft}">{escape(badge)}</text>
  <line x1="{KEY_X}" y1="{divider_y}" x2="{CARD_RIGHT}" y2="{divider_y}" stroke="#334155" stroke-opacity="0.8"/>"""


def backlog_card(y: int, height: int) -> str:
    parts = [
        card_header(
            y=y,
            height=height,
            title="Unsolved backlog",
            badge="3 CLEARED",
            palette=OPENAI,
            clip_id="clip-backlog",
            border_opacity="0.45",
            badge_size="12",
            badge_spacing="0.1em",
            divider_offset=62,
        ),
        (
            f'  <rect x="{CARD_X + 16}" y="{y + 142}" width="{CARD_W - 32}" height="30" rx="7" fill="{ORANGE}" '
            f'fill-opacity="0.09" stroke="{ORANGE}" stroke-opacity="0.28"/>'
        ),
    ]
    for offset, year, problem, outcome in BACKLOG_ROWS:
        base = y + offset
        highlight = outcome == "architecture"
        weight = 700 if highlight else 400
        year_fill = ORANGE if highlight else "#64748b"
        problem_fill = "#f8fafc" if highlight else "#e2e8f0"
        outcome_fill = ORANGE_SOFT if highlight else TEAL_SOFT
        outcome_size = 12 if highlight else 13
        parts.append(
            f"""  <text x="{KEY_X}" y="{base}" font-family="{MONO}" font-size="12" font-weight="{weight}"
        fill="{year_fill}">{escape(year)}</text>
  <text x="{CARD_X + 84}" y="{base}" font-family="{SANS}" font-size="15" font-weight="{weight}"
        fill="{problem_fill}">{escape(problem)}</text>
  <text x="{CARD_RIGHT}" y="{base}" text-anchor="end" font-family="{MONO}" font-size="{outcome_size}"
        font-weight="{weight}" fill="{outcome_fill}">{escape(outcome)}</text>"""
        )
    return "\n".join(parts)


def transition_pill(*, gap_top: int, gap_bottom: int) -> str:
    width, y = 380, gap_top + 28
    x = CARD_CENTER
    arrow_base = gap_bottom - 14
    workflow = '<tspan fill="#93c5fd">durable Python workflow</tspan>'
    return f"""  <line x1="{x}" y1="{gap_top + 2}" x2="{x}" y2="{arrow_base + 1}" stroke="{BLUE}" stroke-width="2.5"/>
  <polygon points="{x - 8},{arrow_base} {x + 8},{arrow_base} {x},{gap_bottom - 1}" fill="{BLUE}"/>
  <rect x="{x - width // 2}" y="{y}" width="{width}" height="28" rx="14" fill="#101d35"
        stroke="{BLUE}" stroke-width="1.3"/>
  <text x="{x}" y="{y + 18.5}" text-anchor="middle" font-family="{SANS}" font-size="13" font-weight="700"
        fill="#f1f5f9" xml:space="preserve">Hard architecture → {workflow}</text>"""


def workflow_key(label: str, baseline: float) -> str:
    return (
        f'  <text x="{KEY_X}" y="{baseline}" font-family="{MONO}" font-size="11" font-weight="700" '
        f'letter-spacing="0.08em" fill="#64748b">{escape(label)}</text>'
    )


def workflow_card(y: int, height: int) -> str:
    header = card_header(
        y=y,
        height=height,
        title="Durable MindRoom workflow",
        badge="RESUME-SAFE",
        palette=GOOGLE,
        clip_id="clip-workflow",
        border_opacity="0.55",
        badge_size="11.5",
        badge_spacing="0.08em",
        divider_offset=60,
    )
    lab_y, review_y, result_y = y + 74, y + 130, y + 180
    chip_gap = 10
    chip_w = (VAL_W - (len(LAB_CHIPS) - 1) * chip_gap) // len(LAB_CHIPS)
    lab_chips = []
    for i, (lab, models, (tone, tone_deep, tone_soft), opacity) in enumerate(LAB_CHIPS):
        chip_x = VAL_X + i * (chip_w + chip_gap)
        center = chip_x + chip_w // 2
        lab_chips.append(
            f"""  <rect x="{chip_x}" y="{lab_y}" width="{chip_w}" height="44" rx="8" fill="{tone_deep}"
        fill-opacity="{opacity}" stroke="{tone}" stroke-opacity="0.55"/>
  <text x="{center}" y="{lab_y + 18}" text-anchor="middle" font-family="{SANS}" font-size="12.5" font-weight="700"
        fill="{tone_soft}">{escape(lab)}</text>
  <text x="{center}" y="{lab_y + 34}" text-anchor="middle" font-family="{MONO}" font-size="11"
        fill="#cbd5e1">{escape(models)}</text>"""
        )

    pre_gate_w, arrow_w = 124, 26
    arrow_x = VAL_X + pre_gate_w
    arrow_y = review_y + 19
    parallel_x = arrow_x + arrow_w
    parallel_w = CARD_RIGHT - parallel_x
    reviewers = (
        f'<tspan fill="{ORANGE_SOFT}" font-weight="700">Opus 5.5</tspan> + '
        f'<tspan fill="{TEAL_SOFT}" font-weight="700">Astra</tspan>'
    )
    result = (
        '<tspan fill="#93c5fd" font-weight="700">pipefunc v0.94.0</tspan> · '
        f'<tspan fill="{TEAL_SOFT}">MapSpec.lowered</tspan> · <tspan fill="#e2e8f0">100% cov</tspan>'
    )
    return f"""{header}
{workflow_key("MODELS", lab_y + 26)}
{chr(10).join(lab_chips)}

{workflow_key("REVIEW", review_y + 23)}
  <rect x="{VAL_X}" y="{review_y}" width="{pre_gate_w}" height="38" rx="8" fill="{TEAL_DEEP}"
        fill-opacity="0.18" stroke="{TEAL}" stroke-opacity="0.6"/>
  <text x="{VAL_X + pre_gate_w // 2}" y="{review_y + 23.5}" text-anchor="middle" font-family="{MONO}"
        font-size="12.5" font-weight="700" fill="{TEAL_SOFT}">Sol · $0.39</text>
  <path d="M{arrow_x + 4},{arrow_y} H{parallel_x - 4} m-4,-4 l4,4 -4,4" fill="none" stroke="#94a3b8"
        stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="{parallel_x}" y="{review_y}" width="{parallel_w}" height="38" rx="8" fill="#111827" stroke="#334155"/>
  <text x="{parallel_x + parallel_w // 2}" y="{review_y + 23.5}" text-anchor="middle" font-family="{SANS}"
        font-size="13" fill="#94a3b8" xml:space="preserve">{reviewers}</text>

{workflow_key("RESULT", result_y + 22)}
  <rect x="{VAL_X}" y="{result_y}" width="{VAL_W}" height="36" rx="8" fill="#0f172a" stroke="#334155"/>
  <text x="{VAL_X + VAL_W // 2}" y="{result_y + 22.5}" text-anchor="middle" font-family="{MONO}" font-size="12.5"
        fill="#94a3b8" xml:space="preserve">{result}</text>"""


def build_svg() -> str:
    dots = "".join(f'<circle cx="{cx}" cy="{cy}" r="1.4"/>' for cx in range(44, 600, 36) for cy in range(44, 600, 36))

    top_y, top_h = 58, 192
    bottom_y, bottom_h = 334, 236
    backlog = backlog_card(top_y, top_h)
    transition = transition_pill(gap_top=top_y + top_h, gap_bottom=bottom_y)
    workflow = workflow_card(bottom_y, bottom_h)

    metric_parts: list[str] = []
    mx = 0
    for value, label, width, tone in METRICS:
        metric_parts.append(
            f'    <rect x="{mx}" y="0" width="{width}" height="80" rx="10" fill="#151d29" '
            'stroke="#263244" stroke-width="1.2"/>'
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
  <title>Solving my unsolved problems</title>
  <desc>One orchestrator and five models from three labs tackle the backlog. Sol's $0.39 is the median for a fresh
        full-diff review at high effort. The ragged-array patch has 100% line and branch coverage.</desc>
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1120"/>
      <stop offset="55%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <radialGradient id="glow-teal" cx="76%" cy="22%" r="42%">
      <stop offset="0%" stop-color="{TEAL}" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="{TEAL}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-blue" cx="78%" cy="80%" r="42%">
      <stop offset="0%" stop-color="{BLUE}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="{BLUE}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-left" cx="12%" cy="40%" r="36%">
      <stop offset="0%" stop-color="{ORANGE}" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="{ORANGE}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="accent-line" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="{TEAL}"/>
      <stop offset="50%" stop-color="{BLUE}"/>
      <stop offset="100%" stop-color="{ORANGE}"/>
    </linearGradient>
  </defs>

  <!-- Background & ambient glows -->
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow-left)"/>
  <rect width="1200" height="630" fill="url(#glow-teal)"/>
  <rect width="1200" height="630" fill="url(#glow-blue)"/>

  <!-- Subtle dot grid on left -->
  <g fill="#94a3b8" opacity="0.08">
    {dots}
  </g>

  <!-- Left column: Editorial Typography -->
  <rect x="64" y="64" width="44" height="4" rx="2" fill="url(#accent-line)"/>
  <text x="122" y="71" font-family="{MONO}" font-size="14" font-weight="600"
        letter-spacing="0.14em" fill="#94a3b8">NIJHO.LT</text>

  <g font-family="{SANS}" font-size="56" font-weight="800" letter-spacing="-0.02em">
    <text x="64" y="186" fill="#f8fafc">Solving my</text>
    <text x="64" y="252" fill="{BLUE}">unsolved</text>
    <text x="64" y="318" fill="#f8fafc">problems</text>
  </g>

  <g font-family="{SANS}" font-size="20" fill="#94a3b8">
    <text x="64" y="376">One orchestrator, minimal models from three labs,</text>
    <text x="64" y="406">and a durable MindRoom workflow in Python.</text>
  </g>

  <!-- Bottom-left key metrics strip -->
  <g transform="translate(64, 490)">
{chr(10).join(metric_parts)}
  </g>

  <!-- Right column: the backlog and the durable workflow -->
{backlog}

{transition}

{workflow}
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
