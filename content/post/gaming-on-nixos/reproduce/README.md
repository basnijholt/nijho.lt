# Reproducing "Gaming on Linux: hardmode with NixOS"

Source for this post's social / OpenGraph preview card.
The facts on the card mirror the post and its `modeLifecycle` plot (`../plots.js`), taken from [`basnijholt/dotfiles` at `1838764a2`](https://github.com/basnijholt/dotfiles/tree/1838764a207315658ed950b0bd89a80cbbac5373): `gaming.nix`, `gaming-mode.py`, `sunshine-mode.sh`, `sunshine.conf`, and `nvidia-undervolt.nix`.

## What is included

- `make_social_card.py` and `social-card.svg`: source generator and vector source for `../featured.png` (2400x1260 OpenGraph / social preview card, rasterized via `rsvg-convert`).
- The NixOS snowflake geometry, rotations, and gradients are copied verbatim from [`NixOS/nixos-artwork`](https://github.com/NixOS/nixos-artwork) (`logo/nix-snowflake-colours.svg`, CC-BY 4.0).

## Commands

The generator only uses the Python standard library.
It finds `rsvg-convert` on `PATH`, then in `/nix/store/*librsvg*/bin/`, and otherwise falls back to `nix run nixpkgs#librsvg --`.

```bash
./make_social_card.py             # writes social-card.svg and ../featured.png
./make_social_card.py --svg-only  # writes social-card.svg only
```

Text uses the `'Inter', 'DejaVu Sans', system-ui, sans-serif` and `'JetBrains Mono', 'JetBrainsMono Nerd Font', 'DejaVu Sans Mono', 'Fira Code', monospace` stacks.
The committed PNG was rendered with DejaVu Sans and JetBrainsMono Nerd Font (librsvg 2.63.4), and every box leaves room for a real DejaVu Sans Bold face too.
