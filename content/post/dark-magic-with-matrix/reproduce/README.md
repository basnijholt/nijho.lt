# Reproducing "Dark magic with Matrix"

Source for this post's social / OpenGraph preview card.

## What is included

- `make_social_card.py` and `social-card.svg`: source generator and vector source for `../featured.png` (2400x1260 OpenGraph / social preview card, rasterized via `rsvg-convert`).
- `mindroom.png`: the MindRoom logo on the card, rendered from `assets/logo/logo-mark.svg` in [mindroom-ai/mindroom](https://github.com/mindroom-ai/mindroom).
- The Matrix logo is the path from [Simple Icons](https://simpleicons.org/), kept in the generator.
- The message and the two laptop screens are an illustration, not a screenshot.

## Commands

The generator only uses the Python standard library.
It finds `rsvg-convert` on `PATH`, then in `/nix/store/*librsvg*/bin/`, and otherwise falls back to `nix run nixpkgs#librsvg --`.

```bash
./make_social_card.py             # writes social-card.svg and ../featured.png
./make_social_card.py --svg-only  # writes social-card.svg only
```

The committed PNG was rendered with DejaVu Sans and JetBrainsMono Nerd Font.
