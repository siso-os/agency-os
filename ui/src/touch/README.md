# Touch: how it feels in the hand

Every app of the kit answers the hand and shows what changed. Most of it needs no line of code.

| What | Who does it | You write |
|---|---|---|
| Buttons, tabs, rows and cards go down where they are touched and spring back | `touch()`, started by the kit's `Button` and `ToastProvider` | nothing. A box that opens something and is no button: `data-press`; one that must not answer: `data-press="none"` |
| A button shows its own work, its tick, or a shake and the reason | `Button` | `act={async () => ok \|\| why}`, or `busy={saving}` when somebody else knows |
| A message tells the button that was pressed how it went | the toasts | nothing |
| Bin, plane, copy, archive, star, heart, pin do what they say | `signs.ts` | nothing: use the lucide sign |
| Digits roll, words cross over | `Live`; `StatusBadge` and `StatTile` have it | `<Live>{money(owed)}</Live>`; `from` for what they saw last time |
| The title and the rows settle the first time a page is opened | `closeUp` | the frame of the app does it |
| Words that are being written settle | `useSettle(ref, writes)` | one line |
| How far down a long page | `touch.css` | `data-touch-reads` on what scrolls |

## Rules it keeps
- A press answers on the next drawn frame, and at the latest after 80 ms (a finger on a row waits three frames, or every scroll would press one).
- The words are in the page the whole time, so they can be read out, copied and found. What moves is a picture over them, hidden from screen readers.
- Nothing moves because a page was opened again. A figure rolls when it became another; a title and its rows settle once.
- A title is readable from the first frame: it says where one is, so it lifts a few pixels and never hides.
- More than six changes in one stroke are another page and no event: they stand there at once.
- No width changes, no layout moves. Only `scale`, `translate` and `opacity`, on top of whatever else moves the same thing.
- Less motion: everything stands there at once, and a refusal is said in words.
- Times come from `ui/src/motion/time.ts`. A drawing (a rolling digit, a flying plane) may take longer: nobody waits for it.

To press all of it, with the code beside each: the showroom, page Touch (`#/touch`). Tests: `ui/test/touch.test.tsx`, `ui/test/touch-words.test.tsx`.
