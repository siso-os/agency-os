# The stage

One thing in 3D behind its still picture. `Stage thing="cup"` (or `gift`, `key`) is ours, made in code in the look's own
colours; `Stage src="…/chair.glb"` is a product's own model, turned by hand or with the arrow keys.

```tsx
import { Stage } from '@siso-blocks/bos/stage'
<Stage thing="gift" width={236} />
<Stage src={product.model} alt={product.name} still={<img src={product.picture} alt="" />} />
```

- **Still first.** The drawing or the picture is in the page. The rest (about 8 KB) is fetched once the thing is on the screen
  and the page has nothing else to do. On a phone, with less movement asked for, when bytes are being saved, without WebGL or
  with a file it cannot read, the still picture simply stays.
- **No package.** `glb.ts` reads plain models: faces, colours, one picture for each part, up to 6 MB. Squeezed (Draco,
  meshopt) and moving models are refused. A 3D library would weigh fifty times as much for the same view.
- **Ours are shapes, not files** (`things.ts`, built from the few solids in `shapes.ts`), so there is no licence to keep and
  they follow the look. A new one starts from a drawn scene of the same name in `../art/scenes.tsx`, with the part that is
  replaced in a `<g data-thing="">`.
- **Somebody else's model** is shown only where its licence allows it, and its maker is named beside it.

`bos/test/stage.test.ts` holds what is read, what is refused, and that ours are whole.
