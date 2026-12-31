Press the pen in the workspace header or use Control/Command + Shift + Period to write a private Docs page. Done returns to your work. Open takes you to the page. An untouched note creates nothing.

The first nonblank input goes through the existing Docs writer with the author's ID as the only reader. The workspace outbox handles offline changes. Retry reuses the same page ID.

Run `npx vitest run --project blocks bos/test/workspace-private-note.test.ts --maxWorkers=2` to check visibility, reconnect, retry, undo and literal text.
