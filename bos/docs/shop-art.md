# Art of its own for a shop

A shop looks made for its house when its pictures are: one room, one light, one pair of colours, and goods photographed straight on. This is how the art of
the example shop (`workspace/src/sample/shop`) was made, written so that it can be done again for any business: put their words where the brackets are.
A client's own photographs always come before drawn ones, and a thing that is really for sale is shown by its real photograph.

| What | How large | Where it goes in the shop's settings (`workspace/src/shop/settings.ts`) |
|---|---|---|
| The room by day, in the evening, at night; the same camera three times | 1536 x 1024 | `scenes[].picture`, `pictureEvening`, `pictureNight`; `worktop: true` when things stand on a worktop |
| Each thing alone, on nothing, and on white | 800 on nothing; 320, 800, 1400 on white | `scenes[].spots[].things[].alone`; the picture of the goods row |
| One wide room for each category, empty, its floor or table level across the picture | 1600 x 900; 320, 800, 1400 wide | `lineups`, by shelf: `{ picture, shape, stand, places }`. In each place what may stand there, with how wide it is in centimetres; what is sold out makes way for the next. Two things or more, or the page opens as it did. `more` names what else may stand there once somebody chose one kind of the category. A clock or a hanging lamp says `hung: 'wall'` or `'ceiling'` |
| Silk for the sale and for the foot | 1536 x 400, 1920 x 1100 | `art.band`, `art.foot`; the foot of the house's own green, light folds and all, takes `art.footShade: 28` instead of 50 |
| Gifts, alone on nothing | 1400 wide | `art.gift`, and its width for its height in `art.giftShape` |
| Tall stages, plain at the top | 1024 x 1536 | `stagePictures`, by shelf: `{ url, stand }`, `stand` is how far up things stand, in parts of a hundred |
| Tall corners of a room, dark and plain at the top, their floor or table from 80 to 86 parts down | 832 x 1248 or larger | the same `stagePictures`, with `corner: { tall, at, spots }`: `tall` is how many centimetres one sees from top to bottom, `at` which part of the photo a narrow panel shows; in each spot what may stand there, with its middle `x` and its foot `y` in centimetres, and `top` for what stands on it. A phone shows one thing of the shelf in front of a strip of the same photo. `sample/shop/corners.ts` is the example |
| Over each part of Good to know: a wide still on a dark table, the left 45 parts plain and dark for its name | 1400 x 788 | `art.know`: `{ bring, back, promise, pay }` |
| Three wide banners, dark at the left | 1536 x 864 | `panels[].picture`, with `dark: true` |
| Logo for light and for dark, and the emblem alone | drawn as outlines | `logo.url`, `logo.night`, `logo.symbol` |

Keep `sizes` in the settings the same as the sizes in the file names (`-320`, `-800`, `-1400`), then each screen loads only what it needs. Look at every
picture before it goes in: letters spelled right, no extra handles, no cups that float.

## The house
Every picture in `brand/` was built as one family for **Hearth & Loam** (heritage kitchen & homewares).  
To regenerate the same twenty-asset set for **any other business**, substitute the curly-bracket tokens below:

| Token | Value used for Hearth & Loam |
|---|---|
| `{brand}` | `Hearth & Loam` |
| `{tagline}` | `Goods for the home` |
| `{main colour}` | `evergreen (deep #12352a, main #1d5a45, pale #e8f0ea)` |
| `{metal}` | `brass gold (#c99b4a, light #ecd09a, dark #8f6a2b)` |
| `{light surface}` | `warm cream (#f7f2e8)` |
| `{negative colours}` | `blue, purple, teal, pink, neon` |
| `{feel}` | `a hundred-year-old British kitchen shop in a good street, rich, calm, warm, expensive` |
| `{what they sell}` | `kitchenware and goods for the home` |
| `{motifs}` | `an arched hearth whose flame is a leaf, between two bay sprigs` |
| `{room}` | `heritage kitchen` |
| `{backdrop details}` | `evergreen shaker cupboards with brass knobs, handmade cream glazed tiles, an open oak shelf with a trailing plant and cream ceramics, a tall cream timber window at the left with garden light` |
| `{hero worktop}` | `pale warm cream honed limestone/marble worktop` |
| `{why-made subject}` | `a cook's hands (no face) in dark rolled linen sleeves polishing a copper-and-brass saucepan with a cream linen cloth, beside cut crystal and a second polished pan` |
| `{why-brought subject}` | `three stacked evergreen and textured cream gift boxes tied with fat brass-gold satin bows on a weathered stone doorstep beside a bay planter, lit by a brass wall-lantern at dusk` |
| `{why-shown subject}` | `a heritage bay shopfront window glowing warmly at night with polished copper pans, cream stoneware, crystal glassware, and candlelight reflected faintly on dark damp cobbles` |

---

### Typography & Licences

Used for `logo-on-dark.{svg,png,webp}` and `logo-on-light.{svg,png,webp}` (outlined vector paths, **not** image-model text):

- **Font**: `Cinzel` (variable weight TTF `Cinzel-VF.ttf`, Google Fonts `ofl/cinzel`), rendered at `wght=580` for `{brand}` and `wght=500` for `{tagline}`.
  - Copyright 2020 The Cinzel Project Authors (`https://github.com/NDISCOVER/Cinzel`).
  - **Licence**: SIL Open Font License, Version 1.1 (`raw/fonts/Cinzel-OFL.txt`).
- **Alternate downloaded**: `Cormorant SC` (`ofl/cormorantsc`), SIL OFL 1.1 (`raw/fonts/CormorantSC-OFL.txt`).
- **Script**: `raw/make_logos.py` converts exact glyph contours to `<path>` outlines via `fontTools`, pairs them with `emblem.svg` (vector SVG + light PNG) or the sculpted 3D `emblem.png` (dark PNG/WebP), and renders via `rsvg-convert`.

---

### 1. Emblem (`emblem-ideas.png`, `emblem.png`, `emblem.webp`, `emblem-512.webp`, `emblem.svg`)

#### `emblem-ideas.png` (1024×1024)
```text
Generate a single clean concept sheet in 1:1 square aspect ratio showing FOUR (4) distinct heraldic luxury brand emblem ideas arranged neatly in a 2×2 grid on a plain solid very-deep {main colour} background, with generous spacing between the four emblems and NO text, NO labels, NO numbers, NO borders around the grid cells. Every idea depicts {motifs} for {feel}, rendered in realistic 3D sculpted polished antique {metal} relief like a cast-{metal} crest or wax seal stamp. Simple, bold, iconic single silhouette that still reads clearly at 28 px. Make the 4 designs genuinely different: (1) classic tall Roman arch with vertical leaf-flame and curved bay sprigs; (2) low wide hearth arch on stepped plinth with outward sprigs; (3) minimalist sweeping arch-to-flame crest between upright sprigs; (4) beaded circular medallion housing the arch and flame with a laurel base. Zero text, letters, numbers, captions, or watermarks. Zero {negative colours}.
```

#### `emblem` finished hero (1024×1024 transparent PNG + WebP)
```text
Using the chosen top-left emblem from emblem-ideas.jpg as exact reference, generate ONE finished hero version centered generously on a completely flat, uniform, shadowless matte charcoal-black (#0a0a0a) background (no cast shadow, no glow, no vignette, no grain) for crisp transparent cutout. Bold tall Roman arch with beveled cast-{metal} profile, single iconic vertical leaf-flame split down its curved vein inside, flanked symmetrically by two curved bay/laurel sprigs (5–6 sculpted leaves per stem). Museum-grade sculpted 3D polished antique {metal} relief, bold enough to read at 28 px, occupying ~74% of canvas, perfectly symmetrical. Zero text, numbers, borders, or watermarks.
```

---

### 2. Logos (`logo-on-dark.{svg,png,webp}`, `logo-on-light.{svg,png,webp}`)

Built programmatically in `raw/make_logos.py` — **not** image-generated:
- Canvas: `1200×260` transparent.
- Left mark: `emblem.png` (dark PNG/WebP) or `emblem.svg` (both SVGs + light PNG/WebP), `188×188`.
- Wordmark: `{brand}` uppercased in `Cinzel wght=580`, cap height `58px`, tracking `0.10em`.
- Hairline divider: `1.2px` `{metal}` rule between wordmark and tagline.
- Tagline: `{tagline}` uppercased in `Cinzel wght=500`, cap height `17px`, tracking `0.34em`, centered under wordmark.
- Dark variant: vertical metallic `{metal}` linear gradient with soft drop shadow. Light variant: flat deep `{main colour}` (`#12352a`).

---

### 3. Kitchen in three lights (`kitchen-day`, `kitchen-evening`, `kitchen-night` — 1536×1024 & 768×512 WebP)

#### `kitchen-day`
```text
Generate a photorealistic editorial interior photograph in 3:2 landscape (1536×1024 or wider) for {brand}, selling {what they sell}. Straight-on symmetrical one-point architectural view looking directly at a wide {hero worktop}. TOP 0% to 57%: softly out-of-focus background (shallow depth of field, creamy natural bokeh) showing {backdrop details}. Calm, airy morning daylight from the left window. MIDDLE 57% to 90%: wide, expansive, COMPLETELY EMPTY {hero worktop} spanning 100% edge-to-edge in sharp focus with subtle veining and faint reflection of the left window light and {main colour} cupboards — zero objects, zero bowls, zero towels, zero boards, zero faucets. BOTTOM 90% to 100%: thick straight beveled front slab edge running level edge-to-edge. Colours: {main colour}, {metal}, {light surface}, warm natural oak. Zero {negative colours}. Feel: {feel}. No people, no text, no logos, no watermarks.
```
*Post-processing note*: Refined via one image-to-image camera-raise pass (`v6`) to eliminate the far-left corner gap and bring the back edge from 64.9% up to 60.2%. A gentle `GaussianBlur(radius=3.2)` was composited strictly above `y=615` for Hasselblad-style optical bokeh matching the foreground edge.

#### `kitchen-evening` (pixel-locked from `raw/kitchen-day.jpg`)
```text
Using raw/kitchen-day.jpg as the EXACT architectural and geometric reference (pixel-locked camera, cupboards, window, shelf, plant, ceramics, {metal} hardware, tiles, worktop edges and veining — move, add, or remove NOTHING), relight this exact {room} for golden evening / dusk. Outside the left window: warm golden-amber sunset sky fading into dusky olive-sage foliage. Warm tungsten/candlelight washes softly across the cream tiles, {main colour} cupboards, glowing {metal} knobs and pulls, and oak shelf. Empty {hero worktop} shifts to warm candlelit cream-champagne with richer golden-amber specular glow and slightly deeper {main colour} shadow on the far right. Zero {negative colours}. Zero added objects, zero people, zero text.
```

#### `kitchen-night` (pixel-locked from `raw/kitchen-day.jpg`)
```text
Using raw/kitchen-day.jpg as the EXACT architectural and geometric reference (pixel-locked — move, add, or remove NOTHING), relight this exact {room} for deep warm night. Outside the left window: completely dark quiet night garden (charcoal-{main colour} shadow, zero blue sky). Intimate low warm {metal}/candlelight under-cabinet glow washing down the cream tiles and gleaming off the {metal} hardware against dark shadowed {main colour} cupboards. Empty {hero worktop} becomes dramatically darker and moody with warm amber-gold central reflections and shadowed edges. Clearly night yet legible for bright studio products. Zero {negative colours}. Zero added objects, zero people, zero text.
```

---

### 4. Gifts & Band (`gifts` 1400×840 transparent PNG/WebP, `band` 1536×400 WebP)

#### `gifts`
```text
Generate a single glossy luxury 3D promotional cluster illustration (landscape ~16:9, shaped ~5:3) of 4–5 wrapped gift boxes, gleaming blank gold coins, and curling {metal} satin ribbons for {brand}. Centered with generous empty margin on ALL four sides against a completely flat, uniform matte #050505 background (no floor, no shadow plane, no fog, no glow haze, no cropped edges). 2–3 deep {main colour} lacquered/satin-matte boxes with crisp beveled lids and {metal}-edged trim, 1–2 {light surface} rigid boxes, fat lush sculpted metallic {metal} satin bows and wide ribbons, blank embossed {metal} coins (zero numbers/symbols), spiralling satin ribbon streamers, and tiny faceted {metal} confetti diamonds. Cinema 4D/Octane commercial 3D lighting. Zero {negative colours}, zero text, zero logos.
```

#### `band` (cropped to 1536×400)
```text
Generate an ultra-wide luxury editorial background texture banner composed cleanly across the center horizontal band: rich draped {main colour} silk satin in long, gentle diagonal-horizontal folds. Left 55%: calm, darker, smoothly shaded {main colour} silk for crisp white/cream serif text legibility. Right 45%: luminous warm {metal} rim light raking softly across curved silk crests where glossy gift boxes sit in front. Subtle fine silk weave realism. Zero {negative colours}, zero text, zero objects, zero dust/sparks, zero watermarks.
```

---

### 5. Footer (`footer` 1920×1100 & 960×550 WebP)
```text
Generate a wide 16:9 luxury background texture photograph where white text lies across ALL of it: darkest deep {main colour} silk satin draped in long, calm broad diagonal waves, accented with TWO razor-thin graceful curving threads of warm {metal} light (one arcing low left-to-center, one rising lower-center to upper-right) and a delicate restrained scatter of tiny warm {metal} dust motes low in the bottom-right corner. Stay consistently dark and quiet everywhere for high white-text contrast. Zero {negative colours}, zero bright hotspots, zero text, zero logos, zero objects.
```

---

### 6. Five Tall Stages (1024×1536 & 512×768 WebP)

Shared frame grammar across all five:
- **TOP 0%–45%**: smooth, calm, deeply shadowed plain deep `{main colour}` painted plaster wall — zero clutter, zero glare (serif headline copy sits here).
- **76%–88%**: flat, empty surface in sharp focus across the full width (product cutout stands here).
- Zero `{negative colours}`, zero people, zero text, zero products on the surface.

| File | Subject |
|---|---|
| `stage-cook` | Sunlit cream handmade tiles in soft focus with diagonal golden morning window-mullion shadow from the left; empty honed pale `{light surface}` limestone worktop and beveled slab edge over dark `{main colour}` shadow. |
| `stage-coffee` | Matte `{main colour}` plaster wall with soft diagonal morning sunlight; potted olive plant in terracotta tucked on the far right only; empty solid warm natural oak counter and beveled edge over shadowed `{main colour}` cabinetry. |
| `stage-table` | Deep `{main colour}` plaster wall; single slender antique `{metal}` candlestick with lit cream taper candle tucked at the far right edge; empty dark walnut/oak dining table edge with warm candlelit wood grain over deep shadow. |
| `stage-living` | Deep `{main colour}` plaster wall and matching painted skirting board at ~74%; heavy warm `{light surface}` flax linen curtain grazed by gentle right daylight down the far right border only; empty wide-plank oiled natural oak floor across lower 75%–100%. |
| `stage-plinth` | Deep `{main colour}` plaster wall; centered wide cylindrical honed pale `{light surface}` marble plinth rising from bottom edge, flat empty circular top across ~75%–88% lit softly from upper-left. |
| `corner-cook` | Dark `{main colour}` wall cupboards across the top quarter; under them a `{metal}` rail with one bundle of herbs; cream handmade tiles with soft window light; empty honed stone worktop from 80 parts down. |
| `corner-table` | `{main colour}` panelled wall with one small lit `{metal}` wall lamp in the middle; empty oak table top from 82 parts down. |
| `corner-living`, `corner-bedroom` | `{main colour}` ceiling and cornice, `{light surface}` plaster wall; a sash window in the middle with one `{main colour}` curtain, in the bedroom with a thin white one beside it; window light on wall and floor; empty oak floor from 86 parts down. |
| `corner-dining` | `{main colour}` boarded ceiling, a sash window with ivy outside, `{main colour}` panelling under it; empty oak floor. |
| `corner-storage` | `{main colour}` ceiling, a half-open `{main colour}` door in the middle with light coming through; plain wall at its right, where the things stand; empty oak floor. |

---

### 7. Three Wide Banners (`why-made`, `why-brought`, `why-shown` — 1536×864 & 768×432 WebP)

Shared frame grammar across all three:
- **LEFT HALF (0%–50%)**: calm, deeply shadowed `{main colour}` atmosphere, softly out of focus, low contrast for large `{light surface}`/`{metal}` serif words written by the webpage.
- **RIGHT HALF (50%–100%)**: richly lit editorial subject in warm `{metal}` / candlelight with deep velvety shadows.
- Zero `{negative colours}`, zero faces/heads, zero text/signs/logos/watermarks.

| File | Right-half Subject |
|---|---|
| `why-made` | `{why-made subject}` |
| `why-brought` | `{why-brought subject}` |
| `why-shown` | `{why-shown subject}` |

## The goods

All 16 products were generated individually (one `image-generator` run at a time, inspected full size, regenerated when needed) using the same commercial studio photography specification so every piece can stand together on one worktop.

### Shared Photography Specification
- Camera straight on, centered at the product's middle height, raised ~8° (10–14° for multi-piece pot/pan groups so rims and lids remain readable).
- 100 mm telephoto lens, zero lens tilt, minimal perspective distortion, crisp straight vertical lines.
- Product faces dead-on straight at the camera (0° to at most 15° turn).
- Large soft studio softbox from the upper left for smooth glossy gradients, plus a thin bright rim highlight running along the right edge.
- Pure flat solid white background (`#FFFFFF`) edge-to-edge, only a faint tight contact shadow under the base.
- Whole product inside the 1024×1024 (1:1) frame with ~6% margin on all four sides.
- Original shapes only (no copy of real makers' silhouettes or logos). Only items 1–3 carry the word `TOVIK` in small raised metal letters.

### Post-Processing Pipeline (`goods/_process.py` + `goods/_config.json`)
- Outputs per item: `<name>-1400.webp`, `<name>-800.webp`, `<name>-320.webp` (pure `#FFFFFF` background, 6% padding), and `<name>-cut.webp` (800×800 RGBA transparent, decontaminated edges, no white rim, contact shadow removed).
- Glass items (`blender`, `juicer` smoked hopper, `grinder` glass hopper, `jars` empty upper walls) use targeted luminance-to-alpha transparency + un-premultiplication so the ground/cabinets show through instead of white blocks.
- Each cutout was visually verified in `goods/_qa/<name>-qa.png` on white, evergreen `#12352A`, and a textured wall/counter test, plus `goods/_qa/SHEET-CUT.png` and `goods/COUNTER.png`.

### Item Prompts

1. **`espresso`** — Brushed stainless steel and matte black original Scandinavian-design countertop espresso machine, matte black steam wand on the right, stainless portafilter with matte black handle pointing slightly forward-left, white ceramic cup filled with dark espresso and golden crema on the drip tray, round chrome dial and two minimalist buttons, raised silver metal `TOVIK` centered on upper front steel fascia. No other text or gauges.
2. **`kettle`** — Tall tapered electric kettle in deep glossy evergreen enamel (`#153d30`), slim circular brushed stainless steel power base with single toggle switch, polished steel lid rim, flat round knob, angular left spout, ergonomic right D-handle, raised silver metal `TOVIK` on lower front body. Turned ~12° so spout and handle silhouette cleanly.
3. **`toaster`** — Rounded-rectangle two-slice toaster in glossy warm cream enamel (`#f0e9da`), horizontal polished stainless steel band, centered dark chrome `TOVIK` letters on the band, brushed steel top deck with two slots barely visible at ~8° elevation, minimal chrome browning dial and cancel button, slender right-side chrome lever, dark base trim with tucked feet.
4. **`mixer`** — Original sculptural tilt-head stand mixer in deep glossy evergreen enamel (`#153d30`), polished brushed stainless steel mixing bowl seated in circular base lock ring, stainless wire whisk hanging centered inside bowl, one minimal brushed steel dial on right side of head. Turned ~12–15°, no brand or text.
5. **`blender`** — Minimalist countertop blender with heavy matte black anodized metal foot, single brushed steel rotary dial and two chrome buttons, tall crystal-clear fluted borosilicate glass jug (empty, crisp refractive edges against `#FFFFFF`), glass loop handle on right, steel blades visible at bottom collar, matte black lid with clear center cap. Unbranded.
6. **`airfryer`** — Satin-matte charcoal black (`#1b1d1f`) softly-rounded squircle countertop air fryer, recessed pull-out drawer seam, solid brushed warm brass horizontal handle, single subtle brass-ringed top dial, recessed dark foot plinth. No screen, LED text, or logos.
7. **`juicer`** — Tall dark gunmetal brushed stainless steel vertical slow masticating juicer, smoked translucent charcoal feed hopper at top, capped front-left juice spout, open back-right pulp chute, minimalist brushed steel lower dial, compact dark steel base. Unbranded, no fruit or cups.
8. **`casserole`** — Round enameled cast-iron Dutch oven in deep oxblood red (`#7b1d20`) with stepped concentric beveled domed lid, wide flat cast-iron side loop handles, machined solid brushed warm brass cylindrical lid knob. Unbranded.
9. **`pots`** — Matching five-piece set of mirror-polished straight-sided stainless steel cooking pots with welded brushed-steel handles and flat clear tempered glass lids, arranged symmetrically in a two-row tiered group (tall stockpot back-center, two medium Dutch pots flanking back, casserole front-left, saucepan with long handle front-right). Camera raised ~10–12°, unbranded.
10. **`copper`** — Matching trio of thick-walled satin-burnished warm rose-copper pans with brushed stainless steel linings and riveted dark-bronze long handles (large sauté pan back-center, medium saucepan front-left, smaller skillet front-right). Camera raised ~12–14°, unbranded.
11. **`knives`** — Architectural sloped solid European white oak knife block holding six matching forged stainless steel kitchen knives with dark charcoal triple-riveted ergonomic handles and brushed steel bolsters in a graduated left-to-right row. Turned ~12°, unbranded.
12. **`grinder`** — Tapered cylindrical-squircle electric burr grinder in glossy warm cream enamel (`#f0e9da`), brushed steel collar and spout, matching cream catch cup, crystal-clear cylindrical glass hopper three-quarters filled with dark-roasted coffee beans and flat cream/steel lid, single lower-front brushed steel dial. Unbranded.
13. **`ricecooker`** — Softly-rounded cylindrical drum rice cooker in silky matte porcelain white (`#f3f2ef`), crisp thin horizontal brushed warm brass accent band at lid seam, single minimalist brass-ringed round touch button centered on front, flush recessed feet. No LCD or text.
14. **`boards`** — Three stepped upright kitchen chopping boards (European white oak front and back, satin-matte evergreen `#153d30` middle, carved top finger tabs) seated in a slim natural white oak and brushed stainless steel slotted countertop holder. Turned ~10–14°, unbranded.
15. **`mills`** — Matching pair of waisted turned European white oak salt and pepper mills (left slightly taller, right slightly shorter) with solid brushed warm brass domed grinding caps, collars, and base rings standing side by side with clean breathing gap. No letters, logos, or loose grains.
16. **`jars`** — Stepped trio of clear cylindrical borosilicate glass storage jars with oiled pale European white oak push-on lids (left medium: whole dark coffee beans; center tall: dried penne pasta; right short: fine white sugar), each filled two-thirds with clear empty glass above. No labels or text.

## The same thing in more colours

A visitor taps a colour and the kettle in the kitchen changes with it, so only the paint may differ: shape, angle, size in the frame and light stay. Give the image model the finished photograph as the picture to change, and ask for one thing: the new enamel. Then lay the new cut-out on the first one and measure how much of the outline they share (what both cover, divided by what either covers). Make it again under 0.96; the ten in the example lie between 0.97 and 1.00. Where the model moves the outline, recolour the photograph itself: mask the enamel, change hue and lightness, leave steel, letters and glass alone.

In the shop a colour is one more word in `colours` of the thing, one more photo under the same name, and one more line in the place where it stands (`room.ts`). A set such as "All in cream" is a list of places and colours.

## Whole rooms, ready to buy

Every set of a room (`sets` on a scene: a name and what stands where) that is not on the page already becomes a card there: a picture of the room with its
things in it, what all of it comes to today, and one press that puts all of it into the cart. Nothing is drawn for it. A set needs three things for sale
to count and a shop three such sets, else the part is not there; five are shown, one of each room in turn. So give each room two or three sets
with a character of their own (`For somebody who cooks`, `Light and quiet`), and choose things that belong together, for they are now seen side by side. The owner
moves the part or puts it away under Shop, Front, like any other.

## As much of the room as somebody wants

On the page of a product that has its place in a room, the room stands below its photos with three choices: only this, with the two things that stand nearest,
or the whole room, each with its sum and one press for the cart. The picture shows what is chosen, and with the whole room one steps back and the light turns to
evening if the room has that photo. It is the fullest of the ready-made sets the thing belongs to (`roomWith`, `stepsOf` in `shop/room.ts`), so name a thing in the set it
looks best in. A colour without its own cut-out in the room shows the room and nothing to choose: give it one (`alone`) and the choices come by themselves.

## Every thing opens in its room

A product's page opens with the thing large in a room, when its row has a cut-out (`alone`, a picture with nothing behind it, with `wide` in centimetres and
`shape`, its width for its height). Put it in a scene, or in `more` of its category's line-up: then it stands on its own page and not in the head of the category.
Give every colour its own; the first room found is used for all of them (`stagedIn` in `shop/room.ts`).

- How it stands follows from the row: on the floor or the table, `hung: 'wall'` free above the table, `hung: 'ceiling'` on a cord, and wider than 120 cm on a
  wall it is a curtain and reaches down. What lies flat, like cutlery, says `flat`; its picture is seen from a low seat and brings its own shadow.
- A lamp says where its shade is (`light`), one colour for itself if its picture differs. Then it shines.
- Something sold as itself, an ex-display chair, stands there as its model does, until it has a photo of its own.
- Look at a cut-out on blue before it goes in: on white nobody sees the white stripe, the clear glass or the corner that got lost.

## The shops one can walk into

An address under Shop, About can have a photo of its front, the same at dusk, and the days and hours it is open. With a photo it stands on the first page under
**Visit us** and on every product's page beside the address. By day the day photo is shown, from five in the afternoon the one at dusk, and the other comes up
under the pointer. **Open now, until 18:00** is worked out on the clock of the house, and a day the whole house is shut counts. Without hours nothing is said.
Take both photos from the same spot (16:9, 1400 px wide or more), with the sign in the upper half: the lower left corner carries the opening.

## Good to know

`/good-to-know` says what a shopper wants to know before paying: delivery, sending it back, the guarantee and how to pay, with the shops and their hours
below. Nobody writes it: every line is read from the ways, promises and payments already set under Shop, so it cannot fall behind them. What the shop says
nothing about has no card, and with fewer than two cards there is no page and no link. The foot of every page, the picture panels and the sitemap lead to it.
Without `art.know` each card shows a neutral picture of ours.

## The counter: somebody who answers

**Shoppers can ask a question** (Shop, Selling) puts somebody behind a counter on every page: a round button with their face on a computer, **Ask** in the bar at
the foot of a phone, **Ask about this** beside each product. It opens a card over the page, and works as a page (`/s/ask`) without the script. Every answer is
made of what the shop already says: ways of delivery, promises, hours, addresses, ways to pay, the goods with their prices and stock. Nothing is made up; what is
not written goes to the inbox with the thing it was about. No AI runs behind it, so it costs nothing and answers at once (`shop/ask/`).

The shopkeeper is four cut-out pictures in `shop.keeper`: `hello`, `think`, `here`, `note`. One is enough; without any the shop's sign stands there. To make them:

- One figure from the waist up, facing us, head to waist filling the height, the arms inside the frame. The same figure, clothes, light and size in all four.
- On one plain colour that is in neither the hair nor the clothes, then cut out (webp with a clear ground, 320, 800 and 1400 px like every other picture).
- Poses: a raised hand; a hand at the chin; both open hands low in front; writing on a pad. Look at the edges on the colour of the house before they go in.

On the shelf behind stand up to six small things from the rooms of the shop (pictures alone, no wider than 34 cm, no higher than 46 cm), as big as they are for
each other.

## More than one photo of a thing

The picture field of a row in the list of goods holds one picture or a list. Every photo after the first is a further one of **that** row:

```ts
picture: ['…/low-sofa-cream-800.webp', '…/low-sofa-cream-room-800.webp', '…/low-sofa-cream-near-800.webp']
```

- The page of a thing shows the photos of the colour or size somebody picked first, then one of each other. Picking another changes them (`galleryOrder`).
- A photo that runs to its edges, a room or a part from near, fills its frame; one on white keeps the air around it. An uploaded picture is measured for it
  (`goods/look.ts`). One kept elsewhere says it in its name: `-room` or `-near` at the end (`shop/shots.ts`).
- The second face of a card is its first room photo, else its first photo from near: it comes when somebody points at the card or goes to it with the keyboard.
- Where at least two thirds of a list have a room photo, the list gets a button **In a room**: those cards turn to it. The shop remembers it in that browser.
- Something tall (a lamp, a mirror) keeps its whole photo on its page on a computer; the others fill the frame.
- The further photos are fetched when they are wanted, so a list weighs the same as with one photo each.
- Good order: in a room, another side, near. Two or three are enough. Show the thing itself: same colour, same model.

## Up close: one thing, seen nearer and nearer

On the page of a thing its photo can stay in place while one scrolls: it goes to one part of it after another, and there a picture of that part opens like a
magnifying glass. Write the parts into `close` of the shop's settings, under the id of the row in the list of goods:

```ts
close: { 'low-sofa-cream': [
  { pic: '…/arm-1400.webp', title: { en: 'Square arms', vi: 'Tay ghế vuông' }, line: { en: 'A seam along every edge.' }, at: [88, 44, 3.4] },
  { pic: '…/room-1400.webp', title: { en: 'Against a dark wall' } },
] }
```

- `at` is where the part is on the thing's own photo: so many hundredths from the left, from the top, and how many times nearer (3 to 5 for a part, 1.5 for a side
  view). Left out, the whole thing is there: right for a last picture of it in a room.
- Two to five parts (`MOST_CLOSE` in `shop/near.ts`). One picture alone shows nothing. Square pictures, 320, 800 and 1400 px, real photos of this very thing.
- Thing with more colours: give each colour its own, or only one; the page says which colour it is of and changes with the one somebody picks.
- No script runs: it is a stylesheet (`.nr-` in `shop.css`) tied to scrolling. In a browser without that, or for somebody who wants no movement, the same
  pictures lie side by side with their words below.
- Say one thing a person can see in the picture, in a few words. The example shop has fifty of them (`sample/shop/close.ts`).

## The whole window

From 1280 px a room has a button **Whole screen** on its photo. It grows until the window is the room (`[data-whole]` on `.rm-lit`, `grow` in
`shop/live.ts`), and goes back with its cross or Esc; a game or a card on top of it is closed first. Nothing has to be made for it: the same photos are
asked for in a larger size, so keep a room's photo at 1400 px or more. In a wide, low window the things stand smaller than the photo, so the tallest one
still has its top.
