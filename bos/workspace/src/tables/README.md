# Project updates

Open **Tables → Projects → By state**, open a project and choose **Add update**. Pick a health, write the reason and press **Post** or **Ctrl/⌘+Enter**. Enter starts a new line. Escape keeps the draft while the record is open. **History** shows newest first. **Undo** is available for eight seconds after confirmation.

The Projects table (`projects`) uses root row remarks. Readers see the last dated report. Posting requires permission to change that row. Guests and shared client pages receive no update. Changing the stage or progress never sets health.

Run the checks from the package root with `node_modules/.bin/vitest run --project blocks --maxWorkers=2 bos/test/workspace-project-update.test.ts`.

## Review a list

Open a name in Customers, Supplier stock or Tables, or press Space in the staff grid. Previous and Next follow the filtered list, including the next page. In the desktop pane, J and K move between records. Escape returns to the current row. On a phone, pull the sheet down or use Back. Use the arrow at the top for the full page.
