# Daily controls

Import from `@siso-blocks/bos` and try the live demos on `/parts`.

- Wrap a chat link in `SwipeRow` with a label, action name and `onAction`. Swipe a little or hold a finger still to reveal the same action as the keyboard and mouse menu. Set `touchOnly` on reorderable rows to preserve their existing hold and mouse drag gestures. Use `commitOnPull` with `useUndo` to run a reversible action on a long swipe.
- Supply `RecordPreview` with the visible order’s index and count, the list as children, the current editor as detail and a per-person width store. In Tables, press Space, browse with J/K, then Escape. Double-click the divider or press Enter to reset it.
- Give `PictureCompare` two equally framed images as before and after. In Chat, attach two pictures and choose Compare pictures. In Studio, open two versions with the divider. Use the arrows, Home and End to inspect the whole of either version.

Run `npx vitest run --project blocks bos/test/forms-daily.test.tsx` from the package root.
