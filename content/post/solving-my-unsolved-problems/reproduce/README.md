# Reproducing "Solving my unsolved problems"

Source for this post's social / OpenGraph preview card.
The facts on the card mirror [`../index.md`](../index.md).
Sol's $0.39 is the median cost of a fresh full-diff review at high effort. The 100% coverage applies to the ragged-array patch.

## What is included

- `make_social_card.py` and `social-card.svg`: source generator and vector source for `../featured.png` (2400x1260 OpenGraph / social preview card, rasterized via `rsvg-convert`).

## Commands

The generator only uses the Python standard library.
It finds `rsvg-convert` on `PATH`, then in `/nix/store/*librsvg*/bin/`, and otherwise falls back to `nix run nixpkgs#librsvg --`.

```bash
./make_social_card.py             # writes social-card.svg and ../featured.png
./make_social_card.py --svg-only  # writes social-card.svg only
```

Text uses the `'Inter', 'DejaVu Sans', system-ui, sans-serif` and `'JetBrains Mono', 'JetBrainsMono Nerd Font', 'DejaVu Sans Mono', 'Fira Code', monospace` stacks.
The PNG was rendered with DejaVu Sans and JetBrainsMono Nerd Font (librsvg 2.63.4).
