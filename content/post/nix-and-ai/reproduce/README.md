# Reproducing "Nix + AI: A heavenly match"

Source for this post's social / OpenGraph preview card.

## What is included

- `make_social_card.py` and `social-card.svg`: source generator and vector source for `../featured.png` (2400x1260 OpenGraph / social preview card, rasterized via `rsvg-convert`).
- The two cards show the imperative and declarative nginx snippets from the post.
- The NixOS snowflake geometry, rotations, and gradients are copied verbatim from [`NixOS/nixos-artwork`](https://github.com/NixOS/nixos-artwork) (`logo/nix-snowflake-colours.svg`, CC-BY 4.0). The halo is mine.

## Commands

The generator only uses the Python standard library.
It finds `rsvg-convert` on `PATH`, then in `/nix/store/*librsvg*/bin/`, and otherwise falls back to `nix run nixpkgs#librsvg --`.

```bash
./make_social_card.py             # writes social-card.svg and ../featured.png
./make_social_card.py --svg-only  # writes social-card.svg only
```

The committed PNG was rendered with DejaVu Sans and JetBrainsMono Nerd Font.
