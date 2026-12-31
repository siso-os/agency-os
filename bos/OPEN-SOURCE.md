# Open source under the Agency OS, decided

One list, so nobody looks it all up again. To change a line, bring a reason stronger than the one that stands here.

**How a block becomes ours.** The project's tests are the examiner: their cases are written down as plain data, our own code has to pass them, and we take a file
only where its licence allows it and it is better than what we have. Our look goes on last, and `bin/look.mjs` has to pass it.

- May be taken: MIT, Apache-2.0, BSD, ISC, and MPL file by file. The notice stays with the file (`PROVENANCE.md`).
- To read only, never to copy: AGPL, GPL, BSL, EPL, Elastic, "sustainable use", "source available". Folders called `ee`, `enterprise` or `premium` are closed inside open projects.

## In use
| Block | Project | Licence | What it does here |
|---|---|---|---|
| Docs | BlockNote core | MPL-2.0 | The page editor. Never its `xl-*` packages (GPL). |
| Whiteboards | Excalidraw | MIT | The canvas. Loaded when a board is opened. |
| Parts of every page | Base UI, Tailwind, Recharts, Lucide | MIT, ISC | Menus, dialogs, charts, icons under our own look. |
| Scanning | @zxing/browser | MIT | Reads codes with the camera. |
| Papers as PDF | @cantoo/pdf-lib, fontkit | MIT | Writes the file, with the letters it uses. Loaded when a paper is opened; the same code draws in a browser, on a server and at the edge. |
| Pictures for sharing | @jsquash/webp, @jsquash/jpeg, @jsquash/png | Apache-2.0 | Google's own readers and writers (Squoosh), as machine code. They open the photo of a product and write the picture a chat shows under its address. The files lie beside the server once it is built; nothing is fetched. Loaded with the first one that is asked for. |
| Places in Vietnam | vietnamese-provinces-database, vietnamadminunits (tables, copied) | MIT | The wards and provinces of today, and what each was called before July 2025. Loaded only where the money is đồng. Notices in `workspace/src/where/vn/NOTICE.txt`. |
| Letters on paper | Be Vietnam Pro | OFL-1.1 | Goes along inside each PDF, only the letters it needs. |
| Tests | Vitest, Playwright | MIT, Apache-2.0 | The suite, and the picture check. |
| Tests of papers | pdfjs-dist, bwip-js | Apache-2.0, MIT | Reads our files back; draws the codes our own encoder has to match. |

## Next, in this order
| Block | Project | Licence | What we take |
|---|---|---|---|
| Booking | cal.diy, timeslottr | MIT | Their cases for free times, clock changes and buffers. The engine is ours. |
| Repeating dates, calendars in and out | rrule, ical.js | BSD-3-Clause, MPL-2.0 | Their cases first; the packages where a pasted calendar has to be read. |
| Money in from the bank | Actual, conciliapyme | MIT | The order in which lines of a statement are matched to bills. |
| Notifications | matrix-js-sdk, Zulip | Apache-2.0 | The order of rules: this room, this topic, my name, quiet hours. |
| Sending again | Activepieces `retry-fetch` | MIT outside `ee` | Eleven lines for what goes out and does not arrive. |
| Forms that ask what fits | SurveyJS core | MIT | Show-if and jumps, with their operators per kind of question. |
| Money and merge rules | fast-check | MIT | Finds the case nobody thought of. |
| Big tables | Teable `packages/`, Grist | MIT, Apache-2.0 | Reading a page of rows by query instead of all of them; Grist's cases for rules on rows and columns against our roles. |

## Later, when somebody needs it
| Block | Project | Licence | Why not now |
|---|---|---|---|
| Rota that plans itself | HiGHS | MIT | A solver in a worker, for more than about 20 people. |
| Signing | @cantoo/pdf-lib | MIT | For contracts as files; agreeing on a page works today. |
| Pay slips | publicodes | MIT | Rules that change by date, kept as data. |
| Gantt | frappe/gantt | MIT | The timeline has no lines between tasks yet. |
| Very long series | uPlot | MIT | Beyond some 50,000 points only. |
| A store in Postgres | PGlite, pg-boss | Apache-2.0, MIT | One file for each business comes first. |
| Finding | MiniSearch | MIT | SQLite finds words by itself; this is for a phone without a connection. |

## Run beside, as a service of its own
LiveKit (Apache-2.0) for calls of more than about four people. VROOM (BSD-2-Clause) for routes. Chatwoot (MIT outside `enterprise`) only where a firm has it already.
Superset (Apache-2.0) only for a firm with its own analysts. AFFiNE only if a canvas is wanted that Excalidraw is not.

## Learn from, never copy
Docs: Outline, Docmost, AppFlowy. Tables: NocoDB, Baserow. Work: Plane, Huly. Customers: Twenty. Forms: Formbricks. Signing: Documenso. Time: Kimai. Firms: ERPNext, Frappe HR.
Rules: Windmill. These may be copied by licence but not by language or shape, so their cases are what we want: Saleor (orders), InvenTree (batches), Gobl (tax and rounding), Formance and TigerBeetle (money that is
turned back, money on hold), Killbill (a payment on its way), CASL (rules on fields).

## Never
Mattermost (source available), Focalboard and Automatisch (nobody looks after them), tldraw and `@univerjs-pro/*` (not free), WhatsApp through anything but Meta's own door: the others get a firm's number shut.
