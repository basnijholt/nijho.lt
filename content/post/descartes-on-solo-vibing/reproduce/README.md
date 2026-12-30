# Reproducing "Descartes on Solo Vibing a Massive Project"

- `./fetch_steps.py` counts my merged pull requests in `mindroom`, `mindroom-chat-legacy` and `mindroom-chat`, and writes `../steps.js` for the chart.
  It needs an authenticated `gh`, and running it later gives newer numbers.
- `./trace_files.py PATH_TO_MINDROOM_CLONE` follows every backend file through git, including renames, sizes and imports, and writes `../files.js` for the animation.
  It needs `uv` and takes about five minutes.
- `./make_social_card.py` draws `../featured.png`.
  It needs `rsvg-convert` and the DejaVu Sans font.
- `../discours-1637.jpg` is a public domain scan from [Gallica / BnF](https://gallica.bnf.fr/ark:/12148/btv1b86069594/f5), found on [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Page_de_titre_de_la_premi%C3%A8re_%C3%A9dition_du_discours_de_la_m%C3%A9thode.jpg).
