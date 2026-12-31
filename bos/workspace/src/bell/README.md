# Bell

Open **News** for Unread, All or Later. Select routine notices with Space, move with J/K or the arrows, mark read or unread with U, and set a personal reminder with H. On a phone, swipe for the same action. Undo stays in the bell for eight seconds.

The shared `useNews` helper selects only eligible items on the current page. `read.ts` checks the recipient and the exact record again before writing or undoing. Alarms need an individual acknowledgement. A reminder changes the recipient's notice and reappears in the bell and Home when due.

From the package root run `npx vitest run --project blocks --maxWorkers=2 bos/test/workspace-bell bos/test/workspace-phone.test.ts bos/test/together.test.ts`.
