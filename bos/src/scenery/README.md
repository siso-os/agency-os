# Scenery

Import `ClaySpot`, `CLAY_SPOTS` and `WORLD_FILES` from `@siso-blocks/bos/scenery`.
Use `<ClaySpot name="shopfront" size={28} />` beside a label or `<ClaySpot name="empty-tray" size={200} dim />` on an empty page. Each 320 px form has an alpha mask for the current action colour. The Clay showroom lists each name and copies its example.

In the workspace, use `<Nothing under scene="payday" title={t.empty} line={t.why}>{action}</Nothing>` for an empty page. The scene chooses a transparent clay object when the page is empty. Use `picture="orders"` to narrow the subject or `spot="order-bag"` to specify the object. Keep the explanation to one sentence and offer one next action when there is one. Use the same translated label for the same primary command in the header and empty page. While the empty page offers that button, the matching header command is hidden.

Import the small registry from `@siso-blocks/bos/scenery/worlds` for a greeting. Pass `WORLD_FILES.forest` to the same painter as the lake. Request only the two hours in the current mix and `land`. Hours run from predawn to night. The land image is an opaque grayscale texture. White hides the sky bodies, black admits sky above the shoreline given by `WORLD_FACTS` and reflections below it. Keep the natural colours when blending. When available, composite the transparent `WORLD_LAMPS[name]` over the scene at dusk, fading out at dawn. The lighthouse lens is at (0.8595, 0.533) from the top left.

## Paper cards

`<Living name="late-bill"><strong>Bill Crane</strong></Living>` from `@siso-blocks/bos/cards` is a cut-paper picture that has real depth under the pointer: a small shader moves the near parts more than the far ones and lets the lamp behind breathe. Without WebGL, or where less motion was asked for, it is the plain picture. `self` lets it move by itself for a moment, and two at most are alive on a page. The words stand on its own paper (`CARD_PICTURES[name].paper` and `.ink`).

`<PaperScene name="fox-closes-till" />` is the scene alone, without the calm foot, in a room that keeps its size. In the workspace a page uses it by name: `<Nothing card="fox-closes-till" scene="first-sale" title={t.none}>{action}</Nothing>` for a page with nothing yet, and `<EmptyLine picture={<PaperScene small name="owl-hangs-watch" />}>` for a line in an empty place. `<WorkEnds place="approvals" ...>` ends a finished list on the picture of its place (`scenes` in `work-ends.tsx`). Use one only for a first or a finished moment that is known: a failed load, a refusal, a missing record and a search without results keep their plain words. A house that chose line icons gets no paper scene.

A new one: paint it 2:3 with the lowest quarter calm, put the PNG in a folder (a square one in `road/`), and run `python3 bin/cards/cut.py <folder> <depth_anything_v2_small.onnx>` from `bos`. That writes the WebP, its depth and the row in `cards.ts`. The pictures are our own, made with a Google image model; the depth model (Depth Anything V2 small, Apache-2.0) is a tool and does not ship.

## Sources and reuse

SISO Labs owns the original clay and the white clay artwork used for the shop, bag, calendar, phone, clock, location pin and coffee. The source records in `packages/ui/art/index.json` list these as `ours`. Each cut has its own colour mask.

The house, magnifier, life ring, gear, tag, tray, team and flag were cut from original Gemini renders. The landscapes use SISO’s lake as the framing reference. Gemini painted three lighting studies per place. Each final sequence keeps noon geometry and transfers local light before colour grading, with no baked sun or moon. [Google’s terms](https://policies.google.com/terms) apply to generated output. No third-party stock images are included.

## Clay studio

`<ClaySpot name="trophy-cup" tier="gold" />` and `<ClaySpot name="star-medal" tier="silver" />` reuse their masks for bronze, silver, gold and brand. An explicit tint wins. Use `flame` for a streak, `rising-sun` for the first arrival and `rest-moon` for rest at the end of a day.

From `bos`, run `python3 bin/sculpt/render.py` with Python 3.10+, NumPy, Pillow with WebP and a C++17 compiler. To preview a single model elsewhere use `python3 bin/sculpt/render.py --out /tmp/clay trophy-cup`. This renders the procedural models only. The original cutouts and painted illustrations stay intact.

Forty-eight pictures, 33 of them procedural. `castle-moat`, `check-lab`, `globe-coins`, `memory-orb`, `mic-bubble`, `org-chart`, `recorder` and `trophy-ladder` have no picture of their own: `CLAY_ALIASES` in `clay-data.ts` draws each with the nearest one and keeps them out of `CLAY_SPOTS`.

To add a model, append its name to `MODELS` in the renderer and its geometry to `mapd` in `packages/siso-blocks/bos/bin/sculpt/clay.cpp`. The origin is at the centre and the frame runs from −1 to 1. Use `put(distance, pigment)` to choose which surfaces take the client colour. Register both WebPs in `clay-files.ts`, add a label in both languages in `clay-data.ts` and update the count in `test/clay.test.ts`.

## A picture that parts under the pointer

`LivingPicture` (`@siso-blocks/bos/living`) takes a flat picture and its depth picture, and lets near paper move over far paper while
somebody looks. `deep` says how far: 1 for a card, about a quarter for a scene as wide as the page. It rests when nobody looks, with reduced
motion, and in a browser without a graphics card of its own. The Module Hub's house, street and Moving day are made with it.
