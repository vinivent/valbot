---
version: 1
slug: "web-src-main-tsx"
primary_target: "web/src/main.tsx"
related_targets: ["web/src/pages/Store.tsx"]
---

# valbot web platform

Scope: the whole authenticated site at valbot.vinivent.dev (Loja, Skin, Favoritas, Coleção, Partidas, Entrar).
Mode: Operate. Audience: the account owner, at night, desktop and phone. Task: see today's skins and decide on
favourites; read queue risk in seconds. Constraints: real data only, Riot art only as data, pt-BR UI with English skin names.
Direction: brief-pinned (Valorant/VALPAW, more premium, feralui-style mesh gradients in project colours); no concept roll.
Unresolved: user has not reviewed; PRODUCT.md facts marked inferred.

## Direction contract

THESIS: A Valorant store you own: each skin sits on a living mesh of its rarity colour, inside a quiet night shell.
Refuses the grey admin dashboard with stat tiles and one accent.

OWN-WORLD: Night ground #0B131A/#0F1923, bone text #ECE8E1, red #FF4655 only for action, countdown, risk and
selection. Rarity palettes (Select blue, Deluxe teal, Premium pink-plum, Exclusive ember-red, Ultra gold) own the
skin stages. Barlow Condensed uppercase for names, prices and titles; Barlow for UI. One top-right chamfer on cards,
buttons and panels; 1px bone hairlines; tabular numerals.

STORY: Open the site, see the four skins of the day with price and reset time, spot a favourite at a glance,
open a skin to see variants and videos, star it; before a ranked game, read who is risky.

FIRST VIEWPORT: Top bar (wordmark, Loja/Favoritas/Coleção/Partidas with red underline, wallet, rank+name, exit).
Account banner on the house mesh with player card art, name#tag, level, rank icon and RR bar. "Loja do dia" title
with live countdown and draining red bar; four rarity-mesh cards in one row at 1440.

FORM: Operate product shell, top bar + content (phone: bottom tab bar). Signature move: drifting rarity mesh stage
per skin with grain; hover lifts the gun and brightens the mesh. seed: none (brief-pinned direction, no roll)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
