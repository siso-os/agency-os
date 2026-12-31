# Project updates

Open **Tables → Projects → By state**, open a project and choose **Add update**. Pick a health, write the reason and press **Post** or **Ctrl/⌘+Enter**. Enter starts a new line. Escape keeps the draft while the record is open. **History** shows newest first. **Undo** is available for eight seconds after confirmation.

The Projects table (`projects`) uses root row remarks. Readers see the last dated report. Posting requires permission to change that row. Guests and shared client pages receive no update. Changing the stage or progress never sets health.

Run the checks from the package root with `node_modules/.bin/vitest run --project blocks --maxWorkers=2 bos/test/workspace-project-update.test.ts`.

## Review a list

Open a name in Customers, Supplier stock or Tables, or press Space in the staff grid. Previous and Next follow the filtered list, including the next page. In the desktop pane, J and K move between records. Escape returns to the current row. On a phone, pull the sheet down or use Back. Use the arrow at the top for the full page.

On a board, in cards, a calendar, a diary or a timeline, press a row and it opens beside that view, which stays as it is. Hold Ctrl or Cmd for a new tab.

The full page follows the list it was opened from: its view, filter, search and order (`shown.ts`). Its arrows, or J and K, go through those rows, also when a change takes a row out of the filter. One press on the way back leads to the list as it was left, searched and scrolled. Opened from elsewhere, it follows the table's first view.

A page of yours gets the same way back from two things: write its filters with `writeHashQuery` (`base/url-state.ts`), and put `data-up` on its link to the list it belongs to (`base/turn.ts`).

A row given to somebody tells them, wherever it was given: on its page, in the table, on a board, or many in one go (one line for all of them). `setValue`, `setValues` and `setMany` in `fields/api.ts` do it by themselves (`fields/given.ts`). A house that has its own rule for it hears that rule alone.
