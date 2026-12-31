# @siso-blocks/ui

The web kit every block's screens share. Chat and Sheets import it; a host's own screens may too.

- **What is in it:** Base UI primitives in shadcn's shape (button, input, dialog, sheet, menu, tooltip, table, card,
  avatar, badge), a side-nav frame, form parts (field, money, quantity, date and range, search select, combobox), lists
  (data table, toolbar, pagination, empty and error states), a drawer, timeline, hover card, stat tiles, charts and
  dashboard parts, a chat thread, an ask box, a save bar, a tour and a scan button.
- **Cut paper** uses the material roles in [default.css](tokens/default.css). Try `background: var(--sys-paper-fold)`, `color: var(--sys-stamp-blue)` and `filter: drop-shadow(var(--sys-shadow-paper-edge))`. A solid object on wood takes `box-shadow: var(--sys-shadow-wood)`. The printed colours stay the same in light and dark rooms.
- **Choosing:** `Select` takes the place of `<select>` (same `<option>`s, or `options` with a face, a colour or a line of help; a
  search over eight rows; `onMake` puts "make a new one" at the foot). `DateBox`, `TimeBox` and `WhenBox` take the place of the
  browser's date fields with the same strings in and out, and read "next friday", "thu 6 toi" and "3h chiều". `ActionMenu` is the
  "…" menu. `<Tips />` once in an app turns every `title=` into the kit's tip. All of them on one form: `controls` in the showroom.
- **Frame:** the side-nav frame's root (`SidebarProvider`) carries `data-kit-shell`, so the page check reads a page on it
  as a kit shell (`hub.py check <url> --surface dashboard`).
- **Words:** Vietnamese by default and English per person (`src/i18n`). `useT`, `makeT` and `getLocale` are what a
  block uses for its own catalog. The language a person picks is kept in `localStorage` under `LOCALE_STORAGE_KEY`
  (`blocks.lang`); a host with its own key calls `setLocaleStorageKey(key)` once at start. Code that a Node test
  reaches imports the words from `@siso-blocks/ui/i18n` (0.4.0): that file alone, typed without the DOM lib, so the
  browser kit stays out of the test's type graph (sheets' `web/lib.ts` and `web/words.ts` do). It is the same module as
  the one `src/index.ts` exports, so the page has one language either way.
- **Money:** amounts are whole minor units of the region's currency. `configureRegion({ currency: 'GBP' })` makes every
  money field, tile and formatter read pence and write pounds. The default is VND, as before.
- **Look:** one token set, `tokens/default.css` (neutral greys, a blue action colour, system fonts), on the `--sys-*`
  roles in `tokens/roles.json`. A partner keeps its own palette in its own file with the same names, loaded after this
  one; no component writes a colour. `css/` holds the Tailwind bridge and theme keys.
- **Light:** one light, straight above. What can be pressed stands up (`--sys-shadow-control`, `--sys-edge`), what is
  typed in is cut into the page (`--sys-shadow-cut`), a press puts it down in 80 ms (`--sys-press`), and what lies over
  the page (a dialog, a menu, `data-raised`) is a step lighter at night. Take the tokens, never a shadow or a glow of
  your own: a new look or a client's colour then needs no drawing. All of it on one sheet: `LightSheet` in the showroom.
- **Ticks and waiting buttons:** `Checkbox` is one thing agreed to, with `some` for the box over a list; on or off at
  once is a `Switch`. A button that cannot be pressed yet says why in one line above it, carries `aria-disabled` and
  `data-off`, and a press on it calls `toMissing('who')`: the cursor goes to the first empty field in
  `<div data-need="who">`, with its fold opened.
- **Tailwind sources:** `css/sources.css` holds the `@source` lines (relative to itself) for the kit's `src` and each
  block's `web` folder. A host's Tailwind 4 stylesheet imports it after `tailwindcss`, because Tailwind skips a
  git-ignored folder that no `@source` names (`../README.md`, "Partner versions").
- **Source only:** there is no build. A host's Vite (or any bundler) reads `src/index.ts` by path; the CSS imports
  are side effects.
- **On a phone:**
  - `DataTable`: a column's `phone: 'end' | 'sub' | 'menu' | 'line' | 'named'` gives it a place in the phone row (under 480 px), whatever its
    `priority`. 'end' sits on the title's line at the right; 'sub' is a muted line under the title. 'menu' is for a "…" button: a column of its own at the far right. 'line' and 'named' share one muted line, "How many 12 · 5 Jan · Mai": 'line' is the value alone, 'named' has its header before it. Neither shows the
    header label, and a placed cell with nothing in it takes no room. The first column is the title. A column with no
    place is a "header: value" line, as before. Loading rows draw as two-bar cards.
  - `StatBand`: `phone="row"` keeps the tiles on one compact row under 640 px, which scrolls sideways inside the band.
    The default, `'grid'`, puts two tiles to a row.
  - Tap targets: at 640 px and under, as on a touch screen, the notification bell, agent-run rows and ai-answer chips
    are 44 px. Under 640 px every `Button` size, `xs` and `sm` and their icons too, is at least 44 px each way (0.3.0;
    `default`, `lg`, `icon` and `icon-lg` from 0.2.0). Its type stays its own size, and above 640 px every size is as
    it was. The search field takes the tap over its whole height, and its clear button is 44 px each way.
    `SearchSelect`'s input takes the control's whole height (36 px, 44 px under 640 px) and its clear button is 24 px,
    44 px under 640 px (0.3.0). From 0.4.0: the command palette's search field is 44 px tall and each result 44 px
    under 640 px (52 px on a sheet, 40 px above); the heatmap's cells, chat's "Gửi lại" and "Thử lại" links are 44 px under 640 px;
    `MoneyInput`'s field takes the shell's height and is never narrower than 44 px, so fit-to-width cannot shrink the
    target under a finger.
  - Type steps: the search field's "/" hint is drawn at the field's own step (`--sys-text-sm`), so it adds no fourth
    size to a band (0.3.0). `StatBand phone="row"`'s unit takes the label's step (`--sys-text-xs`), so a row tile has
    two sizes and a band with a title stays at three (0.4.0). `MoneyInput`'s amount steps down the scale in a narrow
    cell (24 px when its room is under 240 px, 20 px under 160 px) before fit-to-width scales it (0.4.0).
- **Contrast:** words on the command palette (each result's description, the shortcut keys, group headings, the empty
  state's line) read `--sys-ink-muted`, 4.5:1 and up; `--sys-ink-faint` stays for its icons and placeholder (0.4.0).
- **Command palette** (`CommandPalette`, ⌘K): rows, faces or drawn pictures by group (`groups`), Yes and No on the lit row (`actions`; ⌘↵ says
  yes, no key says no), a last row that is always in sight (`last`, ⇧↵), what to start at the foot (`starts`), a slot for a microphone
  (`tools`), a light round the edge in the look's own colour while something is asked for (`busy`), and a whole phone sheet with the field at
  the thumb (`sheet`). Use `actionsFor(item)` to keep a result in place after Ctrl/⌘+Enter and `menu: true` to open its `panel` with Ctrl/⌘+K. `given`: the items are already in their order, nothing is sorted or left out. Used in `bos/workspace/src/find.tsx`.
- **Empty states:** `EmptyTitle` is a heading, `h2` unless `as` says otherwise (`h1` to `h6`, or `div` where it must
  not be one), and looks the same at every level (0.2.1). A page whose whole content is the empty state gives it the
  page's `h1` (`as="h1"`), so readers and the page check (`hub.py check`, line 1) can say which page it is.
- **Tabs:** every `data-*` prop given to `Tabs` goes on the row of tabs (`.kit-tabs-list`) in the first markup, so a
  tour can point at it (`data-tour="inv-tabs"`).
  Too long for a phone, a row whose CSS says `--strip-fit: 1` takes the first way that fits, in `data-fit`: less room
  (2), the numbers under the names (3), the longest name on two lines (4), or it scrolls and the edge cuts through a
  name (5). The desk draws them (`bos/src/desk/screen/scroll-rows.css`); `watchStrip(node)` does it for a row of links.
- **MoneyInput** is a đồng field. It has no currency menu and, by default, no "VND" beside the digits (the ₫ already
  says it). `showCode` brings the code back. A `currencies` list passed outside the type changes nothing.

Tests: `npx vitest run ui/test/` (React rendered on the server and under jsdom; no database). Each test reads files by
its own path, so it runs from any folder, a partner's root included (`npx vitest run blocks/ui/test`).
Where each part came from, with its licence, is in `../CREDITS.md`.
