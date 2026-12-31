# Icons

361 icons drawn by one hand, on lucide's names. The showroom shows them all (`showroom/`, Icons).

```tsx
import { Till, Search } from '@siso-blocks/bos/icons'
// or point 'lucide-react' here with one alias in vite.config and tsconfig: old screens change without an edit
<Search size={16} />                             // says nothing to a screen reader
<Search size={16} aria-label="Search" />         // says its name
```

A name nobody has drawn fails the type check and the build. Draw it, or give it as a second name of one we have.

## Which one

- An icon stands beside its word. Alone only for search, close, more, back, bell, help.
- One idea, one icon, everywhere.
- 16 in a button or a line, 18 in the menu, 20 on a phone. Never above 24: that is a scene or an emblem (`../art`).
- No colour of its own. No emoji and no typed sign (✓ × →) in place of an icon.
- Filled means "you are here": the menu's current row and the phone bar's current tab, by `icons.css`, nowhere else.

## The hand

- The line is **1.5 px on the screen at every size**, as thick as the letters beside it (the stem of a 13 px medium label is 1.48 px). `strokeWidth` is read and not used.
- Round ends, round joins. Corners 2.25 on a frame, 1 on a small part.
- The box is 24 by 24. Everything stays between 1 and 23.
- What looks the same size: square 16.5 (3.75 to 20.25), circle 18.5, wide 19.5 by 13.5, tall 13.5 by 19.5.
- Upright and level lines sit on 2.25, 3.75, 5.25 … 20.25, 21.75: at 16 px that is the middle of a pixel, so they are sharp.
- Two lines are at least 3.75 apart, or they run together at 16 px.
- One drawing of the person, the box, the page, the coin, the arrow, used in every icon that has one.
- Money is a coin or a note with lines, never a currency sign: the same screen sells in any currency.

## Add one

1. Pick the file by what it is: `arrows`, `actions`, `states`, `people`, `goods`, `money`, `papers`, `media`, `places`, `shop` (our own names).
2. `draw('lines', 'filled part')` for a mark, `thing('body', 'marks inside the body', 'lines outside', 'filled part')` for an object that can be a menu row.
   Path text with capital letters is easiest to read. A circle: `M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0z`. A dot: `M12 17h.01`.
3. Look at it at 16, 18 and 20 between its neighbours, light and dark. If you must explain it, draw it again.
4. `npx vitest run bos/test/icons.test.ts`.

`marks.tsx`: three that move (saving, done, sending).
All drawings are original; none is copied from another set.
