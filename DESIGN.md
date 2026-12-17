---
name: valbot
description: A private Valorant store you own; each skin sits on a living mesh of its rarity colour inside a quiet night shell.
colors:
  night-950: "#070c11"
  night-900: "#0b131a"
  night-850: "#0f1923"
  night-800: "#15212c"
  night-700: "#1d2b38"
  night-600: "#2a3a49"
  bone: "#ece8e1"
  bone-soft: "#c9c5bd"
  bone-dim: "#959891"
  red: "#ff4655"
  red-hover: "#ff5c69"
  red-deep: "#c8303e"
  ember: "#ff8a4c"
  plum: "#6b2d5c"
  ok: "#3fd08f"
  warn: "#f5b544"
  rarity-select: "#5a9fe2"
  rarity-deluxe: "#009587"
  rarity-premium: "#d1548d"
  rarity-exclusive: "#f5955b"
  rarity-ultra: "#fad663"
typography:
  display:
    fontFamily: "Barlow Condensed, Barlow, ui-sans-serif, sans-serif"
    fontSize: "64px"
    fontWeight: 700
    lineHeight: 0.9
    letterSpacing: "0.01em"
  page-title:
    fontFamily: "Barlow, ui-sans-serif, sans-serif"
    fontSize: "56px"
    fontWeight: 600
    lineHeight: 1.04
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Barlow, ui-sans-serif, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Barlow Condensed, Barlow, ui-sans-serif, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "0.02em"
  numeral:
    fontFamily: "Barlow Condensed, Barlow, ui-sans-serif, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.04em"
    fontFeature: "\"tnum\", \"lnum\""
  body:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.625
    fontFeature: "\"lnum\""
  body-sm:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.375
  label:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    letterSpacing: "0.1em"
rounded:
  none: "0px"
  sm: "4px"
  chamfer-sm: "8px"
  chamfer-md: "12px"
  chamfer: "14px"
  chamfer-lg: "18px"
  chamfer-xl: "24px"
  chamfer-hero: "28px"
spacing:
  gap-tile: "16px"
  gap-card: "20px"
  card-pad: "16px"
  panel-pad: "24px"
  panel-pad-lg: "32px"
  section: "48px"
  gutter: "16px"
  gutter-lg: "32px"
components:
  button-primary:
    backgroundColor: "{colors.red}"
    textColor: "{colors.night-950}"
    typography: "{typography.label}"
    rounded: "{rounded.chamfer-sm}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.red-hover}"
  button-primary-active:
    backgroundColor: "{colors.red-deep}"
  button-primary-disabled:
    backgroundColor: "{colors.night-700}"
    textColor: "{colors.bone-dim}"
  button-ghost:
    backgroundColor: "{colors.night-700}"
    textColor: "{colors.bone}"
    rounded: "{rounded.chamfer-sm}"
    padding: "0 16px"
    height: "40px"
  button-ghost-hover:
    backgroundColor: "{colors.night-600}"
  button-quiet:
    textColor: "{colors.bone-soft}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  chip-filter:
    backgroundColor: "{colors.night-800}"
    textColor: "{colors.bone-soft}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "36px"
  chip-filter-active:
    backgroundColor: "{colors.bone}"
    textColor: "{colors.night-950}"
  input-token:
    backgroundColor: "{colors.night-800}"
    textColor: "{colors.bone}"
    rounded: "{rounded.chamfer-sm}"
    height: "48px"
  store-skin-card:
    backgroundColor: "{colors.night-850}"
    textColor: "{colors.bone}"
    typography: "{typography.title}"
    rounded: "{rounded.chamfer-lg}"
    padding: "12px 16px 16px"
  skin-tile:
    backgroundColor: "{colors.night-850}"
    textColor: "{colors.bone}"
    rounded: "{rounded.chamfer-md}"
    padding: "10px 12px 12px"
  page-title-band:
    textColor: "{colors.bone}"
    typography: "{typography.display}"
    rounded: "{rounded.chamfer-xl}"
    padding: "28px 32px"
  badge-favorite:
    backgroundColor: "{colors.red}"
    textColor: "{colors.night-950}"
    rounded: "{rounded.chamfer-sm}"
    padding: "4px 10px"
  nav-top-link:
    textColor: "{colors.bone-dim}"
    padding: "0 16px"
    height: "64px"
  nav-top-link-active:
    textColor: "{colors.bone}"
  tab-bar-item:
    backgroundColor: "{colors.night-900}"
    textColor: "{colors.bone-dim}"
    height: "64px"
  toast:
    backgroundColor: "{colors.night-800}"
    textColor: "{colors.bone}"
    rounded: "{rounded.none}"
    padding: "16px"
---

# Design System: VALBOT

## Overview

**Creative North Star: "The Night Armory"**

A quiet night-blue shell that holds still so the skins can move. Every weapon is staged on its own living gradient mesh in the colour of its rarity, drifting slowly under a film of grain; everything around it (navigation, wallet, lists, analysis) is flat night, bone text and thin hairlines. The interface reads as a store you own rather than an admin dashboard: big condensed uppercase names, prices set like scoreboard figures, and one cut corner repeated on every piece.

Red is not decoration. It is the one voice that says "act now, time is running, this is risky, this is selected", and it appears nowhere else in the chrome. Colour richness lives in the skins and their rarity meshes; the chrome around them stays quiet, type-led and almost monochrome, the way Linear or Apple frame their product. The system is dense but calm: the 80-second agent-select read on the matches page and the 21h store reset are both served by tabular numbers and a draining red bar, not by alarm styling.

**Key Characteristics:**
- Night ground in six steps, bone text in three, no white and no grey-neutral greys.
- Red restricted to action, countdown, risk and selection.
- Melted-paint meshes with moving contour lines as the only rich colour on pieces; per-rarity palettes only (page titles are plain type, never a mesh band), over a matte grainy night ground with slow soft glows.
- Barlow Condensed uppercase for names, titles, prices and numbers; Barlow for UI copy.
- A single top-right chamfer on cards, buttons, bands and panels.
- 1px bone hairlines at 8-12% for structure; depth comes from meshes and gradients, not shadows.

## Colors

Cold, low-chroma night with warm bone text and a single hot red; all saturated colour beyond red belongs to the meshes.

### Primary
- **Valorant Red** (red): the action colour. Primary buttons, the favourite badge, the countdown bar, the nav and tab-bar active underline, selected-state rings (chroma swatch, highlighted tile, focused input), the focus outline, text selection, the input caret, risk markers, error text and the error toast icon, and the video player's accent (played progress, volume fill, hovered or focused controls). Hover lifts to **Red Hover** (red-hover); press sinks to **Red Deep** (red-deep).

### Secondary
- **Ember** (ember) and **Plum** (plum): mesh-only colours. They live only in the rarity meshes. Never used as text, fill or border in the chrome.

### Tertiary
- **Rarity colours** (rarity-select, rarity-deluxe, rarity-premium, rarity-exclusive, rarity-ultra): the Riot-supplied tier colours. Each owns a mesh palette for its skin stages (see Components). As small text they are never used pure: the **rarityText** tint mixes the rarity colour 72% with bone in oklab (`color-mix(in oklab, <rarity> 72%, #ece8e1)`) to hold 4.5:1 on night. The pure colour appears only as mesh, and as the fill of an active rarity filter chip with night-950 text.
- **Status** (ok, warn, plus red for danger): the risk vocabulary of the matches page and the "Riot connected" pulse dot. Markers use the status colour as text over a 14% oklab tint of itself.

### Neutral
- **Night 950** (night-950): text on red and bone fills; deepest shadow tone.
- **Night 900** (night-900): page ground, top bar, tab bar, the collection's sticky filter bar.
- **Night 850** (night-850): card and panel bodies; default mesh base.
- **Night 800** (night-800): inputs, inactive chips, skeletons, hovered rows.
- **Night 700 / 600** (night-700, night-600): ghost button rest and hover; icon wells.
- **Bone** (bone): primary text and the active filter chip fill.
- **Bone Soft** (bone-soft): secondary copy and descriptions.
- **Bone Dim** (bone-dim): meta text, inactive nav, labels, placeholder.
- **Hairlines**: bone at 6-12% alpha (rings, dividers, borders); hover raises card rings to 20%.

### Named Rules
**The Red Means Now Rule.** Red appears only for action, countdown, risk and selection. A red element that is none of these is a defect.

**The Colour Lives In The Mesh Rule.** Ember, plum and pure rarity colours are mesh pigments. Chrome stays night and bone; small rarity text always goes through rarityText.

**The Neighbour Hues Rule.** A mesh palette uses neighbouring tones of one hue plus a dark anchor, never its complement (mixing complements turns brown).

## Typography

**Display Font:** Barlow Condensed (with Barlow, ui-sans-serif)
**Body Font:** Barlow (with ui-sans-serif, system-ui)

**Character:** A tall, compressed uppercase display that reads like a scoreboard or a weapon plate, paired with the same family's regular width for calm, legible UI copy. Lining numerals everywhere; tabular numerals wherever a number can change.

### Hierarchy
- **Page title** (Barlow 600, 40px mobile / 56px desktop, 1.04, -0.03em, sentence case): the page's name, alone on the night ground. The chrome speaks in the sans; the condensed uppercase face is kept for the names of things (skins, maps, agents, Riot IDs, bundles).
- **Display** (700, 44px mobile / 60-64px desktop, 0.9, uppercase): the account name and the map in the match hero; 48/72px for the featured bundle name only.
- **Headline** (Barlow 600, 22px / 24px, 1.25, -0.02em, sentence case): section headers ("Loja do dia", "Mercado Noturno"); team panel headers at 17px.
- **Title** (700, 24px lg card / 20px md card, 1.02, uppercase): skin names on store cards; 17px 600 on collection tiles; 18px 600 in video lists.
- **Numeral** (600-700, 18-30px, tabular): prices, wallet, countdown clock (26px, 0.04em), RR and counts. Display face, always `num` (tabular + lining).
- **Body** (400, 15px, 1.625, max 44-60ch): explanations, empty states, panel copy.
- **Body small** (400, 13-14px): meta lines (weapon, queue, time ago), hints.
- **Label** (600, 13px, 0.1em, uppercase, bone-dim): content-group headings such as "Variantes", "Prévia em vídeo", form labels and the matches legend. Buttons and nav use the display face at 15-16px, 600, 0.06-0.08em uppercase.

### Named Rules
**The Scoreboard Number Rule.** Every price, wallet amount, clock, RR or count is set with tabular lining numerals; changing digits never shift layout.

**The Condensed Names Rule.** Skin names, titles, nav and buttons are Barlow Condensed uppercase; running copy is never uppercase and never condensed.

## Layout

Operate-style product shell: a sticky 64px top bar (wordmark, five nav links, wallet, rank and Riot ID linking to the profile, the Grupo button, exit) over a content column capped at 1440px with 16px gutters on mobile and 32px from `sm`. Pages open with the account banner on the store and the profile hero on profiles; everywhere else with a PageTitle, then stacked sections 48px apart, each led by a SectionHeader with the title left and a complement (countdown, count, action) right-aligned on the baseline.

Grids: store and favourite cards 1 / 2 (`sm`) / 4 (`xl`) columns at 20px gaps, so the four daily skins sit in one row at 1440; collection tiles 2 / 3 / 4 / 6 columns at 16px. The skin detail page uses a fluid stage plus a 400px side column from `lg`. Bundle contents use a 1px-gap grid on a bone/8 ground, so hairlines appear as gaps.

Responsive: below `md` (768px) the top nav hides and a fixed bottom tab bar takes over (five icon + label tabs, 64px tall, safe-area padded); main content gets 96px bottom padding to clear it. The wallet collapses to VP only below `sm`; rank and name show from `lg`. Collection filter rows become horizontal scrollers with hidden scrollbars inside a sticky bar under the header.

## Elevation & Depth

Flat by default. Depth comes from the meshes, from bottom-up night gradients that seat text on imagery, and from hairline rings, not from box shadows. Two soft shadows exist, both functional: a drop-shadow under weapon renders so guns float over their mesh, and one ambient shadow under the pieces that float: the login card over its full-bleed mesh and the account menu over the page. Toasts keep Sonner's own faint shadow, and the video player's tooltips and menus keep the library's.

### Shadow Vocabulary
- **Weapon lift** (`filter: drop-shadow(0 18px 24px rgb(7 12 17 / 0.55))`): every WeaponImage.
- **Floating panel** (`box-shadow: 0 30px 80px -20px rgb(7 12 17 / 0.8)`): the login card over the grain field, and the account menu over the page.

### Named Rules
**The Mesh Is The Light Rule.** Surfaces never get shadows to look raised; a piece earns presence by carrying a mesh, and hover answers by brightening and saturating that mesh (brightness 1.1-1.12, saturate 1.25), not by lifting the card.

## Shapes

One corner, cut: the top-right corner of a piece is chamfered with a 45° clip-path; the other three stay square. The cut scales with the piece: 8px on buttons, badges, swatches and inputs; 12px on collection tiles and md cards; 14px default; 18px on large store cards; 20px on match cards; 24px on the match hero, the bundle feature and the login card; 28px on the account banner. The VALBOT mark is the same shape (a red plate with an 8/32 cut and a crosshair).

Everything else is square: filter chips, icon wells, markers, error and empty-state panels, toasts and the video player frame. A 4px radius appears only on the quiet button, the header icon buttons (Grupo and the account menu) and the toast action button; the video player's own controls, tooltips and menus keep the library's rounded shapes. Circles are reserved for status dots. Because the chamfer is a clip-path, borders are drawn as inset rings on an overlay span, never as CSS borders, so the hairline follows the cut.

**The One Cut Rule.** A piece has exactly one cut corner, top-right; never round a chamfered piece and never cut more than one corner.

## Components

### Buttons
Tactile plates, display-face uppercase, 40px tall (48px for the favourite action on the skin page).
- **Shape:** 8px top-right chamfer.
- **Primary:** red fill, night-950 text, 15px 600 at 0.06em, 16px side padding, optional 16px icon before the label; spinner replaces the icon while loading.
- **Hover / Active / Disabled:** red-hover, red-deep, night-700 fill with bone-dim text; 150ms colour transition. Every pressable control (buttons, chips, swatches, star toggles) scales to 0.97 (0.90-0.96 for small squares) while pressed.
- **Ghost:** night-700 at 70% with an inset bone/12 ring; hover night-600. Used for retry and the "already favourite" state.
- **Quiet:** no fill, bone-soft text, 4px radius, bone/6 wash on hover.

### Chips (filters)
- **Style:** square, 36px, night-800, bone-soft 14px 500; active is bone fill with night-950 text. Inside the filter sidebar they shrink to 32px and 13px.
- **Weapon chips:** grouped under small bone-soft labels in buy-menu families (Rifles, Corpo a corpo, Pistolas, Snipers, Submetralhadoras, Escopetas, Metralhadoras), weapon-popularity order inside each group, wrapping. Each carries a tabular count; several can be on at once (OR), and a weapon with no match dims to 35% and disables.
- **Rarity filters:** full-width 36px rows: rarity icon, uppercase 13px name in rarityText, tabular count at the right. Active rows fill with the pure rarity colour and night-950 text; several can be on at once (OR).
- **Colour swatches:** square cells of a 7-column grid filled with the canonical colour (Preto to Marrom, 13 names), inset bone/15 ring; active gets a 2px bone ring offset by 2px and a small night square at the centre. Picking two or more colours keeps only skins that have all of them (AND), which replaces the old palette chips. A swatch counts a skin when that colour covers at least 10% of the image; neutrals need more because every render has some (Branco and Marrom 15%, Cinza 25%, Preto 30%). A swatch with no match dims to 40%, gets a night diagonal slash and disables.
- **Active filter chips:** a removable row above the results: standard 32px chips with the label, an X, and a 12px colour square for colours, then a "Limpar tudo" text link.
- **Facet counts:** every count reflects the other active filters, the search and the owned switch, so a count is the number of results that option would give (weapons and rarities ignore their own facet).
- **Segmented sort:** a night-800 well holding three options ("Mais usadas", "Raridade", "A–Z", each with its hint as a tooltip); the bone fill slides between them with the nav spring.

### Filter sidebar (catálogo)
- **Desktop (lg+):** a 264px sticky left column (top 96px, scrolling inside itself with a thin scrollbar) beside the results. No card around it: sections are separated by bone/8 hairlines, each headed by the 13px uppercase bone-dim label with a "Limpar" text link while it has active options. Order: the owned switch, Raridade, Cor, Arma.
- **Owned switch:** "Esconder as que já tenho" with "N já são suas" under it, and a square 44×24 switch (bone fill with a night knob when on). On by default; shown only when the Riot collection is connected.
- **Results column:** the 48px search input on top, then the result count ("N skins") with the segmented sort on the right, then the active filter chips, then the grid (2 columns, 3 from md, 4 from xl).
- **Mobile (<lg):** the search shares its row with a 48px "Filtros" button (icon only under 640px) whose bone badge counts active filters. It opens a bottom sheet: a native modal dialog, 560px max, night-850 with a 20px cut, blurred night-950/70 backdrop, page scroll locked. It scrolls inside, leads with "Ordenar" under 640px, and ends in a sticky footer with a quiet "Limpar" and the red "Ver N skins".

### Cards / Containers
- **Corner Style:** top-right chamfer sized per Shapes.
- **Background:** night-850 body; stage area carries a mesh.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** inset bone/8 ring on an overlay, bone/20 on hover, 2px red when highlighted or selected.
- **Internal Padding:** 16px on cards, 12px on tiles, 24-32px on panels.

### Inputs / Fields
- **Style:** 48px, night-800, 8px chamfer, inset bone/12 ring, leading 18px bone-dim icon, red caret.
- **Focus / Error:** 2px inset red ring; error text in red 14px below with `role="alert"`.

### Navigation
- **Logo:** the red helmet-in-ring mark (`web/src/assets/valbot-mark.png`, transparent, #FF4655) at 32px in the top bar and 44px on the login card, beside the "VALBOT" wordmark in the display face. The name is always written VALBOT, in capitals like VALORANT, in titles, copy, the extension and the bot's messages; only technical names stay lowercase (`valbot-agent`, files, the domain). On hover it tilts -6° and scales 1.05. Favicons are the same mark (`valbot-32.png` and `valbot-64.png` transparent, `valbot-touch.png` on night-900); when the mark changes, the files get new names so browsers drop their cached icon, and every older icon address (`favicon.svg`, `favicon.png`, `favicon.ico`, `apple-touch-icon.png`) keeps answering with the current mark: Chrome keeps each page tied to the icon address it last saw, and while that address returns 404 it shows the old cached icon forever.
- **Top bar:** night-900, bone/8 bottom hairline; once the page scrolls past 8px it turns into glass (night-900 at 80%, 24px backdrop blur, a soft drop shadow), links in display 16px 600 at 0.08em uppercase, bone-dim at rest, bone on hover and active. The active link carries a 3px red underline at the bottom edge that slides between links with a shared-layout spring (stiffness 500, damping 40).
- **Mobile tab bar:** fixed bottom, night-900, bone/10 top hairline, five equal tabs with a 20px icon over a 12px uppercase label; active tab is bone with a red icon and a 3px red bar at the top edge, sliding with the same spring.
- **Account menu:** the last item of the top bar, a 36px quiet icon button (CircleUserRound and a chevron that flips when open, 4px radius) that discloses a 320px panel under it, right-aligned: night-850, 14px cut, bone/10 ring, the floating panel shadow, a 220ms expo-out drop in. "Contas" label, then one row per Riot account: name in bone 15px with the #tag in bone-dim, a 3px red bar at the left and a red check on the active one ("Vendo agora"), "Acesso de 1 hora · acaba em N min" on pasted logins, and an X (bone-dim, full on row hover) to take the account out when there is more than one. Below a bone/8 hairline: "Adicionar outra conta" and "Sair do VALBOT". Outside click and Escape close it; switching refetches every page and confirms with a toast.

### Mesh (signature)
A melted-paint field drawn by one shared WebGL shader (`web/src/lib/melt.ts`): domain-warped noise runs through a cyclic ramp of the palette (dark anchor, detail, main, highlight), and thin bone contour lines (about 12%) trace the warp like a tactical map, so the surface reads as molten colour with moving detail. Highlights are narrow ridges, not washes, and the field sits 12% toward its base so skins stay in front. It drifts slowly (about 30fps, time scale 0.035) and each piece gets its own pattern from a seed (the skin uuid on cards and stages). A 22% fractal-noise grain overlays in `overlay` blend. One hidden WebGL context renders every surface and copies it into each piece's own canvas, at half the device resolution and at most about 520k pixels. Only pieces in view render, nothing renders in a hidden tab, and the canvas fades in over 700ms on top of the base colour. Without WebGL the old CSS mesh takes over: four drifting radial blobs in a flow layout. Palettes run main field, detail, highlight, dark anchor:
- **House:** red, plum, ember, night-900 on night-850.
- **Select:** blues on #0c1626; **Deluxe:** teals on #071a1d; **Premium:** pink and plum on #180d1a; **Exclusive:** ember and red-deep on #1c0f0e; **Ultra:** golds and amber on #1a1409. Unknown rarities derive a palette by mixing hex values.
- **Paused mode:** in lists (collection, search, favourites tiles) the mesh renders one still frame and only drifts while its tile is hovered, picking up where it stopped. Reduced motion renders still frames everywhere.

### Grain field (page ground)
The page ground is a different material from the pieces on it: matte and grainy where the meshes are glossy, with no warping and no contour lines. A fixed layer behind every page, kept super discreet: night-900 with four very soft radial glows (plum top-left at 30%, red top-right at 13%, a night-blue #21405c low-left at 40%, ember low-right at 8%). Each travels a looping three-point path of 30-38vw and 20-48vh, scaling between 0.88 and 1.18, over 19-27s, out of sync, so the motion is noticeable while the light stays faint. Over them, per-pixel monochrome noise drawn once into a 200px tile at the screen's resolution: 3% normal blend and 20% overlay (2% and 14% on 1x screens). It never scrolls and never carries content. Reduced motion stops the drift. The login sits on the same ground.

### PageTitle
No band, no mesh, no motion: the Page title on the night ground with one bone-soft line under it (16-17px, 62ch max) that carries the page's count inline in tabular bone ("132 skins na conta, separadas por arma."). A bone/8 hairline closes it, 32-40px below the text and 40-48px above the content. Quiet like a document title, so the content below is the first thing with colour.

### StoreSkinCard
A rarity-mesh stage (16:10, 4:3 from `sm` on lg) with the weapon centred at 62% max height, a night-850 fade over the lower third, an optional red Favorita badge top-left, then name (Title), weapon and RarityTag below with the Price right-aligned in the display face. Enters with a 14px rise and fade, staggered 50ms per index, only when its data has just arrived (from cache the page transition does the work). On hover the mesh scales 1.06 and brightens, the gun springs 6px right, -2° and 1.04 scale, and with a fine pointer the whole card tilts toward the cursor (up to 5° by 7°, spring 260/26, 1100px perspective) under a soft-light white sheen that follows the pointer.

### SkinTile
The collection-density version: 16:9 paused mesh stage, 12px chamfer, 17px name, meta line "weapon · rarity" with the separator in bone-dim and the rarity in rarityText. Hover scales the mesh 1.05 and nudges the gun 4px right at -2° over 500ms expo-out. Optional corner badge (bone "Equipada" plate), trailing action (favourite star toggle in a 36px square well, red tint when on) and footer; in the Favoritas catalogue the footer is a 6px palette strip, one segment per colour sized by its share of the image. Tiles share the card's pointer sheen but never tilt.

### Skin page
The stage (16:10 rarity mesh under a radial night vignette, clear in the middle and 60% night-900 at the edges so the weapon reads first, 28px chamfer) leads the left column, with "Prévia em vídeo" directly under it and never wider than the stage. It holds two groups, "Níveis" first and "Variantes" below, each under a 14px bone-soft heading, made of 60px plates (a 44px play well, then "Nível N" or "Variante N" and its kind). Both groups share one grid: 4 columns once the column is 42rem wide (container query), 2 below that, so plates line up across the groups. On phones the section moves below Favoritar. Variant plates show the chroma swatch behind the play icon; the playing plate turns its well red with three bouncing bars. The plate swaps the stage, with a 300ms fade, for the video player, and a square night-950/80 close button (X) sits top-right above it. The right column holds name, meta, price band, "Variantes" swatches in a row with the current variant's name, then Favoritar.

### Video player
`VideoPlayer` (`web/src/components/VideoPlayer.tsx`) wraps Video.js 10's Neutral video skin (`@videojs/react`), lazy-loaded with its stylesheet so only the skin page pays for it, with labels in pt-BR. It is themed only through the skin's public custom properties on `.video-player`: red accent with night-950 text on it, Barlow, no radius, no hairline, night-950 letterbox. Videos autoplay and loop. Controls: play, mute with a volume slider on hover, current and total time, a scrubber showing buffered and played, a speed menu, cast and picture-in-picture where the browser supports them, and fullscreen. While playing they hide after a short idle; a mouse shows them on move and a click in the middle plays or pauses, a touch tap toggles them, and a double tap seeks back on the left third, forward on the right and goes fullscreen in the middle. Opening a video focuses the player, so Space or K (play), arrows (seek 10s, volume), M (mute) and F (fullscreen) work at once, with on-screen feedback. Player focus is a 2px red ring drawn inside the frame (the stage clips anything outside); focused controls fill red.

### Toast
Sonner, set up the way shadcn's `components/ui/sonner.tsx` is: one `Toaster` at the app root (it also covers the login page), `theme="dark"`, bottom-right, with shadcn's variables mapped to house tokens: `--normal-bg` night-800, `--normal-text` bone, `--normal-border` bone/10, `--border-radius` 0, Barlow. A toast is a 13px title with an optional bone-soft description and an optional action (Sonner's bone plate, night text). Variants carry a 16px lucide icon: success CircleCheck in ok, error OctagonX in red, warning in warn, loading a spinner. Toasts stack with the newest in front, expand on hover, swipe away and close after 4s; "saiu das favoritas" carries "Desfazer" and stays 6s. The bottom offset is 24px from `md` and 80px plus the safe area below it, so toasts clear the tab bar; under 600px they span the width with 16px gutters.

### Price
Tabular numerals with the VP icon at 1em before the amount; "Grátis" for zero, "Preço indisponível" in bone-dim for null; struck-through bone-dim for base prices.

### Countdown
A 13px uppercase bone-dim label beside a 26px display tabular clock whose digits roll (the new digit drops in from above over 380ms) as they change, over a full-width 3px track (bone/10) with a red bar that drains as time runs out, animating width over 800ms expo-out.

### Marker
The risk tag on the matches page: square, 28px tall, 12px 600 uppercase at 0.08em with a 16px status icon, coloured in its status colour over a 14% tint of itself (Risco red, Atenção warn, Ok ok, Sem dados and Oculto bone-dim). The match-level Verdict is the solid version: an 8px-chamfer plate filled with the worst status colour and night-950 display text. The page is called "Partida" (`/partida`, `/partidas` still opens it) and holds the current match only. It is live: while an owner account is in agent select and the analysis is running, a night-850 panel with a red/30 ring and a slow red wash from the left takes the page (spinner, "Seleção de agentes · Riot ID" Label, "Analisando os aliados" in 28px Display; "Partida carregando" / "Analisando os dois times" if the match loads with no agent-select report). The report itself is three stacked blocks with 16px gaps. First the match hero: a 24px-cut band, 188px tall (220px from `sm`), with the map's list art at 80% under night-900 gradients from the left and the bottom; the red "Agora"/"Em jogo" tag or an "Última partida analisada" Label, the map in 56-76px Display, "queue · analisada há X" and the Verdict on the right. A report from before the last-5 data gets one dashed note under the hero saying those columns fill in from the next agent select. Then one panel per team ("Seu time", then "Time inimigo"), night-850 with a 16px cut: a header with the team name in 20px Display and, on the right, "Média" with the average rank icon and name of the visible players. On `lg+` the panel is a table: a Label row of column heads (Jogador, Rank, Pico, Últimas 5, Alerta) over rows on one fixed grid (44px agent, 1.25fr player, 1fr rank, 1fr peak, 104px last-5 or 172px with the count from `xl`, 1.4fr alert, 28px button) so every row lines up. Each row: the agent icon in a 44px night-800 well (a "?" until the agent is known), the Riot ID as an underlined button over "Nível N", the 32px tier icon with tier and RR, the peak icon with the peak and its act, the last-5 strip (five 18px squares, newest first, ok green / red / bone-dim with a night-950 V, D or E, each square's title and sr-only text giving result, RR and K/D/A), the risk tag with the flag text under it, and the 28px tracker button (bone/12 ring, ArrowUpRight, new tab). Danger and warn rows get a 3px stripe of their colour on the left edge. Missing data shows an en dash with an sr-only reason. Hidden players keep their agent but read "Jogador oculto" with one bone-dim line, the Oculto tag and no button. Below `lg` each row becomes a card: agent and name on top with the tag and button on the right, then rank and peak (with a "Pico" prefix), the strip with its count, and the flag text. Before the enemy rows exist, the enemy panel holds one quiet line: crossed swords and "Aparece aqui quando a partida carregar." in agent select, a red spinner while it analyzes, the warn icon and the reason if it failed. The legend explains the tags and the underlined name. The page refreshes every 3s during agent select and every 10s otherwise. Across the site, the "Partida" nav item (desktop and tab bar) shows an 8px square red dot with a ping while agent select is on, fed by `/api/live` every 8s.

### Profile
Same hero as the account banner (a night-850 band with a bone/8 inset ring and no mesh, player card wide art at 75% masked in from the right, a night-900 gradient from the left at 80% to 30% to clear that seats the Riot ID while the art stays on the right, 28px cut): Riot ID in Display, level and title below, and two RankPlates on the right, "Rank atual" with the RR bar in the tier's own colour and "Pico da carreira" with the act it happened in. Under it the career strip: one night-850 panel split by hairlines into "Competitivo, todos os atos", the current act and the recent matches, each a row of Label over a 30px tabular numeral. Then "Últimas partidas" full width, "Maestria de agente" and "Armas" side by side under it, and "Accolades" full width as a 1px-gap grid (6 columns at `lg`) of ×count numerals with the record line in bone-dim.
### Match row
A scoreboard strip in a night-850 list: a 3px result stripe on the left edge (ok for wins, bone/25 for losses, bone/10 for draws, never red), a 44px agent icon well, the map in 20px Display with "queue · time ago", the result word over the scoreline, then K/D/A, ACS, ADR and HS as Label over tabular numbers, and up to two accolade tags (square, bone/8, 12px uppercase) plus "+N". The map's list image sits behind the right 60% at 25% opacity, masked to the left. Deathmatch rows show dashes instead of per-round numbers. The whole row links to the match page: night-800 on hover or keyboard focus, a bone-dim chevron on the right that nudges 2px on hover, and the match prefetches on hover.
### Match page
`/perfil/partida/:id` and `/jogador/:puuid/partida/:id`, under a quiet "Voltar ao perfil" link that returns with the profile's scroll when it came from there. The hero is a 24px-cut band with the map splash at 55% under night gradients (left and bottom): "queue · date · duration" over the map in Display, and on the right the result word (ok for wins, bone-soft otherwise) over the score in 72px tabular Display (56px on phones, stacked under the map); deathmatch shows "2º de 12" instead. "Rounds" is one night-850 panel of 48px round plates (25px wide on phones, 30px from `sm`), grouped by half ("1º tempo · Ataque", "2º tempo · Defesa", then "Prorrogação"): round number over an icon for how it ended (skull, bomb, wrench, timer, flag). Rounds won by the profile's team are ok on an ok/14 tint, the rest bone-dim on night-800; a legend under a hairline names the team and the endings that happened. "Placar" holds one 14px-cut table per team (stacked, side by side from `xl`), headed by "Seu time", "Time de Fulano" or "Adversários" with the result word and the team score, sorted by ACS: agent icon well, Riot ID (tag in bone-dim, linking to that profile) or, for everyone the owner does not know, the agent name in bone-soft, then rank icon and name below (plus the agent from `sm`), then ACS, K/D/A, ADR and HS right-aligned in tabular numbers. The profile's player gets a bone/6 wash and a 3px bone bar on the left edge, never red; party members get a small group icon, the owner a "Você" tag, the MVPs a bone plate "MVP da partida" and a bone/8 "MVP do time". A bone-dim note with an eye-off icon explains why some names are hidden. Deathmatch drops the rounds panel and the round stats and becomes one full-width "Classificação" table with the position first.
### Friend row
Avatar (the player card's small art in an 8px-cut square, or the initial on night-700) with a status dot on its corner: ok for in a match (pinging) and online, warn for away, bone-dim for offline. Riot ID 16px 600 with the tag in bone-dim, the activity line below ("Na fila · Competitivo · 1:42", "Competitivo · Summit · 10–9", "Visto há 3 horas"), then RankInline (icon, name, RR) and PeakInline from `sm`/`lg`, a compact rank icon with RR on phones, a quiet message icon button and a chevron. The whole row links to the profile. Groups are "Em partida", "Online" and a collapsed "Offline".
### Chat panel
A right-hand 420px sheet (full screen below `md`) on night-850 with a bone/10 left hairline, sliding in over 450ms expo-out. Header "Conversa" label over the Riot ID. Messages are square plates: theirs night-700 with bone text, yours bone with night-950 text, grouped within 5 minutes, with day dividers in Label style. The composer is the input style with a red 36px send plate; Enter sends, Shift+Enter breaks the line.
### Login
A full-screen split with no outer margin or card. The left column (night-900/90 over the grain field) carries a header (32px mark and 24px wordmark, then a GitHub icon chip and an "Extensão" chip to the latest release, both 36px night-800 chips with an 8px cut), a form block centred vertically and a 12px bone-dim footer, all three on one 520px measure centred in the column so the left and right gaps match ("not affiliated with Riot, the password stays on the Riot page"). The right column is the mascot panel (`LedImage`): the VALBOT robot (`web/src/assets/login-mascote.jpg`, generated with ChatGPT from the logo) drawn by one WebGL shader as an LED wall of 5px cells with a hairline night-950 gap. It powers on like a screen over about 1.1s: a white-hot line two cells tall opens from the centre to full width, holds for a beat, then opens vertically with the picture unsquashing out of it, overexposed at first and settling to its own colours, with red-tinted fronts on the moving edges; the robot then blinks once as it wakes. Cells shimmer slightly, a soft diagonal band crosses every ~14s, cells under the pointer brighten and close their gap, and the robot blinks every 5.2s (a double blink every third time) with a lid that sweeps down over its two eye ellipses. It is sticky, one screen tall and flush with the top, right and bottom edges, split from the form by a bone/8 hairline. Under `lg` it becomes a full-bleed 240-320px band between the header and the form, with bone/8 hairlines above and below. Reduced motion draws one still frame; without WebGL it falls back to the photo. The form block: a 13px Label with the mode ("Entrar", "Nova conta", "Sessão expirada"), a 40-48px Display title and a 16px bone-soft lead that change with the mode, with a "Voltar" link in the header outside entrar. With the VALBOT extension in the browser it holds one red full-width "Entrar com a Riot" that leaves for the Riot page in the same tab. Without it, two numbered steps (a 28px night-700 square with a Display numeral): a red "Abrir o login da Riot" that opens a new tab (it turns ghost "Abrir de novo" once used, and the paste step's "Entrar" turns red), then the address field and "Entrar", each with a 13px bone-dim helper. Every action is 48px tall and spans the block, so the red CTA starts and ends with the field-and-button row under it. The form block is a container: from 30rem wide each field sits in one row with its button; narrower, the button drops under the field. The two steps are joined by a bone/10 hairline from number to number and sit 36px apart, 16px between a step title and its action, 12px to its helper; 40px separate the lead from the steps and 48px the steps from the extension and token rows. Under a hairline, "Melhor com a extensão do VALBOT" is a closed disclosure with the download (ghost, straight from the latest GitHub release) beside a "Novidades e passo a passo" text link to that release, and four install steps. With an extension older than 2.1.0 the disclosure opens as "Atualize a extensão do VALBOT" and the steps are used instead. The owner's token form hides behind an inline text link at the foot. Errors sit in a red/40 bordered box under the lead.

### Extension overlay
The extension covers the Riot return page (`/pt-br/opt_in/`, a 404) the moment it starts loading, with a closed shadow-DOM overlay (`extension/content.js`) that repeats the login card on the same ground with bundled Barlow. Three states, at least 900ms on the first: "Entrando no VALBOT" with a disabled night-700 "Conectando" bar and spinner; "Tudo pronto" with the Riot ID in bone and a red "Acessar o VALBOT" that redeems the ticket; or "Não deu pra entrar" with the reason in the red/40 box and a red "Voltar pro VALBOT". A 13px bone-dim note under all three says the password stays on the Riot page. No check icons.

### Player dialog (matches page)
Opened by a player's name. Same native modal as the Party dialog, 680px max, scrolling inside below 100dvh. The Riot ID in 34-40px Display (tag at bone/55) and the level sit over the player card's wide art masked in from the right; the name shows at once, the rest loads behind skeletons. Two RankPlates ("Rank atual" with the RR bar, "Pico da carreira" with its act), then one bone-soft line with the current act's games and win rate. "Últimas competitivas" leads with the win count in 44px Display (ok green over "/5" in bone-dim) beside a two-line Label, the last-5 strip without its count and the K/D. Below, one row per game on a night-900/60 panel: a 3px stripe in the result colour, the agent icon, the map in 18px Display, "time ago · K/D/A · ACS" (ACS from `sm`), and on the right the result word in its colour with the score, and the RR change under it. The footer holds a ghost "Perfil completo" link to `/jogador/:puuid` and a quiet "tracker.gg" link that opens a new tab. Errors use the ErrorPanel with retry; no history gets a dashed note.

### Accessory store
Under the Night Market on the store page, "Loja de acessórios" with the weekly "Vira em" countdown. A 4-column grid (2 from `sm`, 1 on phones) of 16px-cut night-850 tiles: a 200px stage with a faint bone radial glow holding the item (the card's tall art at 168px with a bone/10 ring, sprays up to 150px, buddies up to 112px, titles as 26px Display text), a "×2" chip when it comes in pairs, then a hairline and the kind Label ("Card", "Spray", "Chaveiro", "Título") over the name in 18px Display, with the Kingdom Credits price on the right.

### InfoTip
A 16px lucide Info glyph in bone-dim (bone on hover or focus) in a 28px hit area, opening on hover, focus or tap a night-800 panel with a bone/12 ring and a soft drop shadow, 13px bone-soft text, at most 320px wide, anchored under the icon's right edge. Escape and blur close it. Used where a number needs a caveat (the weapons lifetime estimate), never for decoration.

### Weapons (profile)
"Últimas partidas" runs the full width; under it "Maestria de agente" ("desde sempre") and "Armas" ("vida toda, N partidas" when the lifetime estimate is on, "N partidas desde dd/mm" without it, "somando o histórico, N partidas…" while the history fills, always followed by an InfoTip explaining the count) sit side by side in two equal columns from `lg`, stacked below. Both are top 6 in the same panel with the same 72px row (48px art well, 20px Display name over a 13px line, Label over 24px tabular Display figures on the right), so their tops, rows and bottoms line up. The weapon's side art sits in a 92x48 night-800 well, then the name over "N abates", and on the right HS and K/D; mastery shows the agent portrait, "role · pts" and Nível.

### Party dialog
A native modal `dialog`, 640px max, night-850 with a 20px cut and a blurred night-950/70 backdrop. Phase label ("No lobby", "Procurando partida") over the queue name in 26px Display; while queueing the elapsed time runs in red tabular Display (a running clock). The owner gets the queue modes as filter chips. Members are rows with avatar, Riot ID, "Dono"/"Você"/"Não está pronto" and their rank and peak. The footer holds the one action: red "Procurar partida" in the lobby, ghost "Sair da fila" while queueing.
### Motion grammar
One easing, `cubic-bezier(0.16, 1, 0.3, 1)` (expo-out), for entrances, mesh hover, image fades and bars. Entrances rise 12-18px while fading in over 450-700ms, staggered 50ms; below-fold sections trigger once on scroll. Springs for things that move under the hand: card guns (220/22), nav underlines (500/40), star toggles (500/18, scale from 0.4-0.5). Colour state changes are 150ms; ring changes 300ms. Meshes melt continuously and slowly (shader time scale 0.035); the grain field's glows travel their own 19-27s loops. Page changes use the browser's View Transitions: the old page crossfades out over 280ms while the clicked card's stage morphs into the skin page stage over 550ms (and back into its card on return); the header and tab bar hold still. Cards prefetch the skin on hover so the page opens complete; when it has not arrived the page opens with the card's name, image and rarity and fills in. Content that replaces a skeleton enters with a 400ms fade and 6px rise. Favouriting bursts eight red sparks out of the star and raises a success toast; removing raises one with "Desfazer" for 6 seconds (see Toast). Under `prefers-reduced-motion` view transitions, tilt and sheen are skipped, mesh drift stops and all durations collapse.

## Do's and Don'ts

### Do:
- **Do** keep red for action, countdown, risk and selection; use ghost or quiet buttons for everything secondary.
- **Do** stage every skin on its rarity mesh, and pass small rarity text through rarityText (72% rarity, 28% bone in oklab).
- **Do** pause meshes in any list that shows many skins and let them drift only on hover.
- **Do** cut exactly the top-right corner, sized to the piece (8px buttons up to 28px hero), and draw its hairline as an inset ring.
- **Do** set every number in tabular lining numerals, and names, titles and prices in Barlow Condensed uppercase.
- **Do** switch to the bottom tab bar below 768px and pad content to clear it.
- **Do** animate with the expo-out curve and springs only for hand-driven movement.

### Don't:
- **Don't** use red as decoration, a section accent or a heading colour.
- **Don't** mix a hue with its complement in a mesh palette.
- **Don't** use ember, plum or a pure rarity colour as chrome text or fill.
- **Don't** round chamfered pieces or add box shadows to cards to make them look raised.
- **Don't** animate every mesh on a dense grid.
- **Don't** use Riot logos, Riot fonts or agent art; skin, rank, map, card and agent-icon images appear only as data from valorant-api (an agent icon identifies who was played, never decorates).
- **Don't** colour a loss red: results use ok for wins and bone for everything else.
