# The marks of the blocks

One idea, one mark: a place wears the same drawing in the menu, on the wall of blocks, in the finder, on a notice and at the
head of its page. Pictures of all of them, in three looks by day and by night: the showroom, `#/marks`.

```tsx
import { BlockMark } from '@siso-blocks/bos/marks'
<BlockMark name="till" size={48} />          // filled; moves once when pointed at
<BlockMark name="till" size={20} quiet />    // one line, for a row of many
```

Without React: `node bos/bin/mark.mjs till --colour '#6b3fd4' > till.svg`.

## The hand

- A 48 grid, drawn between 3 and 45. A 2 px line with round ends, the same width at every size up to 48.
- Two tones of one colour: the line and what is solid wear the look's own, the body has a little of it. One bright point, the
  thing the block is about. No gradient, no glow, no second colour.
- Read at 20: what only shows at 48 is `fine` and stays away under 28. A part that stands before another has a breath of the
  ground round it (`over`).
- It moves once, for 300 ms, and says what the block does: the drawer opens, the paper comes out, the line writes itself.
  Never in a menu, never where less movement is asked for.
- Under 1.5 KB. `bos/test/marks.test.ts` holds the size, the box, the colours, and that every place has one.

## A new one

Add a line to `drawn.ts` (the inks are said at its top), put it beside the others at 24 and 48 in a light and a dark look, and
draw it again if it is the one you see first. The first page does not carry them: the workspace fetches them after it
(`workspace/src/base/marks-late.ts`), and the block's line icon holds the place until then.

## Where they came from

The hand is that of our own landing pages' marks (shop front, seedling, box, robot) and of the scenes in `../art/scenes.tsx`.
Nothing is traced from another set.

## Ceramic page icons

The page chooser calls `(await ceramic()).pagePicture(id)` for a 96 × 96 transparent WebP. Keep the face blue so the business colour can replace it. Cream and gold details keep their colour. Add the matching icon to the public page catalogue and check coverage with `npx vitest run --project blocks bos/test/ceramic.test.ts`.
