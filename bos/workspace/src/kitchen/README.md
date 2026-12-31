# Kitchen board

At the end of Walk the office, choose Photo, Note or Sticker. Drag the paper to move it. With the keyboard, focus the paper and use Space, arrows and Space again. Shift moves farther. Escape cancels. Enter opens the item.

Press a note’s pin to give it two more weeks. A note fades and curls over a fortnight, then drops out of the board. Photos and stickers stay until their author or an owner takes them down.

Desk lazy-loads `KitchenBoard` from `door.tsx` in a 4:3 bay. Files registers one small record per pin. The existing shot store shrinks photos to at most 300 KiB and supplies the bytes separately when the board opens. Live presence carries the grip while another person moves it. Only release saves a position. The board UI and cork texture are absent from Home’s static imports. Run `python3 cork.py` with NumPy and Pillow to redraw `cork.webp`.

[Excalidraw](https://github.com/excalidraw/excalidraw/blob/master/packages/element/src/dragElements.ts) (MIT) informed the drag threshold and displacement from the original grip. This implementation uses board-relative positions and the workspace’s own live connection.

From the package root run `npx vitest run --project blocks bos/workspace/src/kitchen/api.test.ts`.
