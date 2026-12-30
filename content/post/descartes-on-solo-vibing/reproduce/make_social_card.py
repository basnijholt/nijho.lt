#!/usr/bin/env python3
"""Draw `../featured.png` (2400x1260), the preview card for this post, with `rsvg-convert` from librsvg.

The picture is the title page of the 1637 first edition, `../discours-1637.jpg`.
"""

import base64
import subprocess
from pathlib import Path

POST = Path(__file__).resolve().parent.parent
SCAN = base64.b64encode((POST / "discours-1637.jpg").read_bytes()).decode()

SVG = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#141413"/>
  <g transform="rotate(4 930 330)">
    <rect x="742" y="78" width="400" height="540" fill="#000" opacity=".45"/>
    <image x="730" y="66" width="400" height="540" href="data:image/jpeg;base64,{SCAN}"/>
  </g>
  <g font-family="DejaVu Sans, sans-serif">
    <text x="64" y="78" font-size="18" font-weight="bold" letter-spacing="3" fill="#9c9c98">NIJHO.LT</text>
    <g font-size="58" font-weight="bold" letter-spacing="-1.5" fill="#ededeb">
      <text x="64" y="240">Descartes on</text>
      <text x="64" y="314" fill="#ee8257">Solo Vibing</text>
      <text x="64" y="388">a Massive Project</text>
    </g>
    <text x="64" y="466" font-size="25" fill="#cacac6">A vision, no roadmap, and when</text>
    <text x="64" y="502" font-size="25" fill="#cacac6">MindRoom is ready for a team</text>
  </g>
</svg>"""

command = ["rsvg-convert", "--unlimited", "-w", "2400", "-h", "1260", "-o", str(POST / "featured.png")]
subprocess.run(command, input=SVG.encode(), check=True)
