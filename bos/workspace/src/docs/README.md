# Docs

Search titles or page text above Lately. Choose a result to see the passage highlighted, then use Back to return to your search. Select Large covers to browse by picture. In Comments, press a quoted sentence to find it on the page.

Docs and workspace search use the same permission checks and excerpts. Recent visits in the current tab update the order without creating additional shared read receipts.

A comment on a page, a row or a piece made to order tells the people it is about: whoever is named behind an `@`, whoever the row was given to or wrote the page last, and whoever wrote in a thread there that is still open. The box says who will hear before it is sent, keeps what was begun, and the news leads to the comment itself (`?said=<id>`). Nobody is told of what they cannot open. Use `<Say on={{ of, id }} label onSay>` (`say.tsx`) with `remarkOn(box, on, words)` (`remark.ts`). The "…" beside your own comment changes it (only somebody newly named is told) or, while nobody has answered, deletes it, with a way back.

From the kit root, run `npx vitest run --project blocks bos/test/workspace-docs*.test.ts bos/test/workspace-staff-knowledge.test.ts --maxWorkers=2`.

Paste a web address on an empty line to preview it. Escape or one Undo keeps the address. On a blank page, press `/` to start Meeting notes, One to one or Decision. Meeting notes use the current or next shared calendar event. Mention a teammate with `@` on an unfinished checklist item, then select **Review tasks** to choose which assignments to create.

With the showroom running, test clipboard and undo behavior with `node bos/test/workspace-docs-writing.mjs <workspace.html URL>` from the kit root.
