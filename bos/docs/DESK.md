# Parts for a screen: read this before you build one

Everything here is `import { … } from '@siso-blocks/bos/desk'`. Live, in every state: `/kit` (search by what you need, not by name).
Look here first, then in `../src/catalogue.ts`. If a part almost fits, ask for the missing bit instead of writing a second one.

## Colour

The look's colour is what can be pressed and where you are. The second one (`--sys-spark`, gold in the look `iris`) is an ornament:
what waits, or today in a chart. Never a button, never a state: a warning keeps its amber, its word and its icon.

- A panel of your own: `border: 1px solid transparent; background: var(--sys-panel); box-shadow: var(--sys-shadow-card)`.
- Only `transform` and `opacity` move, once, and not for a person who asks for less motion.
- Plain surfaces by default (`data-glow="plain"`). Opt-in `data-glow="lit"` lights five focal points from `--sys-action` and `--sys-spark` (ambient room pools, frosted bar hairline, active nav/tab indicator, primary CTA depth glow, and hover row wash) while keeping every word at 4.5:1 and flattening automatically for `prefers-reduced-transparency`, `prefers-contrast: more`, `prefers-reduced-motion`, and `@media print`. `bos/test/desk-look.test.ts` refuses a colour that costs a word its 4.5:1.

## CI Walls & Shell Help

- **How to use (`SideFrame`):** Every screen gets a 1-click **How to use / Cách dùng** sheet in the top bar showing 3 concise steps for the current screen plus any portaled `<HelpNote>`, `<HelpField>`, and `<PageHead lead>` notes — pages stay prose-free while the sheet is shut (`bos/test/desk-how-to.test.ts`).
- **Finish flows (`NextStep`):** Core save/finish actions hand the operator a `<NextStep>` summary card with the next action focused (`bos/test/desk-next-step.test.ts`).
- **No raw `<select>` over growing lists:** `bos/test/desk-no-raw-select.test.ts` fails on any new raw `<select>` — use `PickOne` from `@siso-blocks/bos/desk` (native select up to 6 items, type-to-search above that).
- **Money formatting & live grouping:** `bos/test/desk-money-walls.test.ts` blocks new plain numeric `<Input>` boxes for money (use `MoneyInput` or `MoneyBox`, which live-groups zero-decimal currencies like VND as you type) and blocks bare money fields or hand-rolled `.toLocaleString()` formatting.

## The shape of a screen

```tsx
<div className="dk-page">
  {/* Drawn in the app's bar. `menu` is the screen's "…": in the bar at every width, so a phone spends no row on it. */}
  <PageHead title="Khách hàng" actions={<Button>Thêm khách</Button>} menu={<MoreMenu items={[…]} />} />
  <HelpNote>Words that explain go here; they are read in "Cách dùng".</HelpNote>
  <div className="dk-tools">  {/* the ONE line between the bar and the work */}
    <SearchInput … /> <SegmentedControl … /> <FilterMenu count={n} onClear={…}>…</FilterMenu>
    <span className="dk-tools-gap" /> <Period … />
  </div>
  …the work: <DataTable>, <ListDetail> or a form that ends in <ActionFoot>
</div>
```

| You need | Take |
|---|---|
| A table people sort and filter | `DataTable` |
| A list where one row is opened, read, decided, next | `ListDetail` + `PickList` |
| Find one customer, product or document and take it | `SearchPick` |
| Open something without leaving the page | `Sheet` |
| Something is wrong, or waits | `Notice`, `NoticeList` |
| Nothing here yet | `EmptyLine` (a failed read stays `LoadFailed`, no match stays `StateNotice kind="no-results"`) |
| The button that finishes a form | `ActionFoot` |
| One document in a drawer | `Paper` |
| It can be taken back | `useUndo` (not `ConfirmDialog`) |
| One tap, and it cannot be taken back once it is done | `useGrace`: it waits six seconds first |
| Change one value | `InlineEdit` |
| It is done, what now | `NextStep` |
| Where a piece of work is | `Steps` |
| Who, when, how much | `Person`, `When`, `Amount`, `Sums` |
| The few figures on top | `Figures` |
| The same few, each with its last days drawn and a page behind it | `KpiRow` with `KpiSpark` |
| Narrow a list, tick rows, seldom needed things, a row's "…" | `Chips`, `PickBar`, `Fold`, `RowMenu` |
| The views of a list, each with its count | `Views` (`workspace/src/base/views.tsx`): same props as `SegmentedControl`, never cuts one at the edge |
| Which days | `Period` |
| Cash at the counter | `Tender`, `Keypad` |
| Scan with a phone / with a hand scanner | `ScanMany` / `useScanAnywhere` |
| Type or paste down a column | `useCellKeys` |
| A few unrelated facts worth a look | `WatchList`, `WatchRow` |

## A figure says what it is

- What a customer owes is never added up on a page. `standsOf` (`order-rules/index.ts`) has it for every customer and currency: `now` (invoices out and debts from before), `late` of it, `old` of it, and `ahead` (ordered, no invoice yet). `owingOf` lists what it is made of. The list, the customer's page, the picker, the calls and the till all read these two.
- `now` and `ahead` are two figures under two names. Two currencies are two sums. A dash means "not known", never nothing.
- "Sold" says whether returns are taken off, a count says what it counts, and the same words never stand over two numbers.
- What somebody sold on a day comes from `soldBy` and `soldOn` (`pay/sold.ts`): the page of their pay and their day report both read it. When an order is late comes from `dueBill` (`order-rules/pay.ts`): the earliest invoice that still waits for money.

## Each part in five lines

**DataTable.** `onOpen={(r) => setId(r.id)}` opens the record from anywhere on the row; the first column's text is the button for the keyboard.
On a phone a row is a card: the first column on top, `phone: 'end'` at its right, `phone: 'sub'` under it; other columns get a line each.
A row's own next step goes in the last column inside `<span data-row-go="">…</span>`: on a phone it stands beside the small line.
`columnFilters={false}` when the page has its own chips or filter menu; `empty={{ title }}` is one line.
Not for a list worked through one by one: that is `ListDetail`.

**ListDetail, PickList.** A list at the left, what is picked at the right; under 1000 px the picked one is a sheet as tall as the screen.
Keep one state, which row is open: `const [id, setId] = useState<string | null>(null)`.
`<ListDetail label="Đơn đang xem" list={<PickList label="Đơn chờ" rows={rows} value={id} onPick={setId} />} open={!!don} onClose={() => setId(null)} title={don?.ten} footer={<Button>Duyệt</Button>}>…</ListDetail>`
Buttons that decide go in `footer`: they stay in view on both. `useSideBySide()` says whether to pick the first row by yourself.
Not for comparing many columns: that is a `DataTable`.

**SearchPick.** Type, answers over the page, arrows and Enter. `find={(q) => …}` asks the server, or `find={(q) => rank(q, list)}` for a list you hold.
`<SearchPick label="Khách" placeholder="Tên hoặc số điện thoại" find={tim} onPick={(a) => setKhach(a.value)} none={(q) => <Button size="sm">Thêm “{q}”</Button>} />`
A hand scanner works: an Enter that comes before the answers waits, and takes the one exact or only match (`codes` holds barcodes).
`remember="khach"` shows the last ones taken as soon as the field is entered; `minChars={0}` asks at once. The field empties after a pick.
Not for a fixed list under twelve choices: `SegmentedControl`, `Chips` or a select.

**Sheet.** From the right on a desk, from the bottom on a phone, where it is pulled down to close and Back closes it.
`<Sheet open={open} onClose={() => setOpen(false)} title="Khách mới" footer={<><Button variant="outline">Đóng</Button><Button>Lưu</Button></>}>…</Sheet>`
The buttons live in `footer`, the main one last. `size` is narrow, normal or wide on a desk; `phone="full"` when there is a lot to read.
The cursor starts in the first field, else on the one main button (`data-autofocus` names another), never on "×". The kit's `Drawer` still works; new screens take `Sheet`.
Not for a yes or no: `ConfirmDialog`.

**Notice, NoticeList.** One line that says a real thing, with at most one action. Tones: `info`, `ok`, `warn`, `crit`.
`<Notice tone="warn" action={<button onClick={…}>Xem</button>}>3 đơn chưa có người nhận</Notice>`
`<NoticeList items={[loi && { id: 'loi', tone: 'crit', text: … }, …]} />` keeps several in the room of one: the most serious shows.
Give `onDismiss` only when hiding it hides no problem.
Never for explaining the screen (`HelpNote`), nor to say something worked (`useToast`, `NextStep`).

**EmptyLine.** `<EmptyLine action={<Button size="sm" variant="outline">Tạo đơn</Button>}>Hôm nay chưa có đơn</EmptyLine>`
One line in the middle of the empty place: what will be here, and the one thing to do about it.
No icon, no paragraph.
A filter that leaves nothing is `StateNotice kind="no-results"` with "Xoá lọc".
A read that failed is `LoadFailed`.

**ActionFoot.** The total and the button that finishes: `<ActionFoot label="Khách trả" value={formatDong(tong)} note={vi_sao}><Button variant="outline">Báo giá</Button><Button>Lên đơn</Button></ActionFoot>`
On a phone it is fixed over the tab bar and the page keeps its room; it steps back into the page while the keyboard is up.
At most two buttons, the main one last; the rest go in a `MoreMenu`.
`note` says why the main button is off. `stick` keeps it in view on a desk too.
One per screen. In a `Sheet` use `footer`.

**Paper, PaperHead, Lines, Facts.** One document open in a drawer: whose it is, the goods, what it comes to, then what to do.
`<Paper><PaperHead name={khach} facts={[ngay, kenh, nguoi_ban]} note={ghi_chu} /><Lines label="Hàng">{dong.map((d) => <Line key={d.id} name={d.ten} hint="NI-24 · 2 × 450.000 ₫" value={<Money value={d.tien} />} />)}</Lines><Sums … /><ActionFoot stick>…</ActionFoot></Paper>`
Empty facts are left out, so no "—". What is looked up now and then goes in a `Fold` under the sums.

**useUndo, ToastProvider.** Do it at once, say it is done, give eight seconds to take it back.
`const undo = useUndo()` … `undo({ done: 'Đã ẩn khách', back: () => post('/api/…/hien') })`; `back` throws or returns words when it could not.
In place of "Bạn chắc chứ?" for anything that can be taken back.
Not for money, stock or a message that left the shop: those wait first (`useGrace`) or are asked (`ConfirmDialog`).
Needs a `ToastProvider` above it. Ours may be nested: a page inside one adds no second stack.

**useGrace.** The sister of `useUndo`, for what cannot be turned round: the answer is taken at once, and nothing happens for six seconds.
`const grace = useGrace()` … `grace({ title: 'Trả Nông Trại Xanh 1.380.000 ₫', line: 'Đang duyệt', go: () => tra(), back: () => hien_lai() })`
The toast says it has not gone yet, a ring empties (and stands still under the pointer or the keyboard), Ctrl Z takes back the last one. Leaving the page sends it.
Where the row shows the ring and its own way back, hand it over: `at: [row]`, with `data-undo` on that button. The toast then comes only when the row has left the window, so Undo never stands there twice.
`go` returns what became of it, read from the book afterwards: `{ type: 'error', title, line }` when it was refused. Never return "done" for what only waits for somebody else.
Not for what must be read before it is agreed to: that is `ConfirmDialog` or the record's own page.
What harms nothing and takes a while (make a backup) waits for nobody: an ask gives its yes `now: { going, did, not }`. It goes at the press, its button says that it is at it and has no Undo, and its end is told on the page (`tell: true`), also when it could not be done.

**KpiRow, KpiSpark** (`@siso-blocks/bos/analytics`). One to six figures from edge to edge, a hair between them and no box; two a row on a phone.
`<KpiRow label="Hôm nay"><KpiSpark label="Đã bán" value={tien} money previous={cung_gio_thu_tu_truoc} against="so với thứ Tư trước" parts={ngay} href="#/orders" /></KpiRow>`
A line from `series` (its days in words in `points`), or a bar for each day from `parts`; `under` draws the period before it faint, `steps` is for a balance.
Every point is a real day. Too few to compare with: leave `previous` and the days out, and the figure stands alone.
Not for a table of figures (`DataTable`) or one plain sum (`Figures`).

**InlineEdit.** Change one value where it is read: tap, type, Enter. Escape puts it back; leaving the field saves.
`<InlineEdit kind="money" label="Giá bán" value={gia} end onSave={async (v) => (await luu(v)).loi} />`
`onSave` returns words when the server refused: the field stays open with what was typed. `check` refuses before asking.
`kind`: `text`, `number` (whole), `money` (whole đồng). `end` for a column of numbers.
Not for something that needs a reason or an approval: that is a `Sheet`.

**Steps.** `<Steps label="Đơn đi tới đâu" items={[{ id: 'a', label: 'Đã đặt', state: 'done' }, { id: 'b', label: 'Đóng gói', state: 'now' }, …]} />`
States: `done`, `now`, `next`, `stopped`. Labels of one to three words, three to six steps.
One line on a desk; on a phone the step now in words and a mark for each other one.
`stack` draws them down the page, with `note` (who, when) under each: the history of one document.
Not as decoration over a form: a form has fields and an `ActionFoot`.

**NextStep.** Shown the moment something is finished, in place of the form: what happened, and the next thing under the hand.
`<NextStep title="Đã bán" value={formatDong(tong)} note="HD000123"><Button>In hoá đơn</Button><Button variant="outline">Đơn tiếp</Button></NextStep>`
One to three buttons, the usual one first. The cursor lands on it, so Enter goes on.
Use it where a person would otherwise have to know which menu comes next.
Something small that worked is a toast.

**Person, When, Amount, Sums.** Who, since when, how much, written one way everywhere.
`<Person name={k.ten} hint={k.sdt} face />` · `<When at={d.luc_tao} late={d.qua_han} />` ("5 phút", "hôm qua 14:20", "12/12/2026")
`<Amount value={d.tong} note="còn nợ 2.000.000 ₫" tone="crit" />`, `was` for the old price, `hidden` for a cost the viewer may not see.
`<Sums rows={[{ id: 'h', label: 'Tiền hàng', value: 700000 }, { id: 'g', label: 'Giảm giá', value: 50000, minus: true }]} total={650000} />`
Long names are cut with "…" and keep the whole name as their title.

**Figures.** Two to five numbers on one line, the number then its name; two to a row on a phone, nothing past the edge.
`<Figures items={[{ id: 'no', label: 'quá hạn', value: '12', tone: 'crit', onClick: () => loc('qua_han'), on: f === 'qua_han' }, …]} />`
With `onClick` a figure is the button to the rows it counts; `on` marks the one shown. `is` and `was` draw "▲ an eighth", `lessIsGood` turns its colour.
Only figures somebody acts on. A count already in a tab or a chip is not said again here.
Colour only for a figure that asks for something.

**Chips, PickBar, Fold, RowMenu.** `<Chips label="Lọc" all="Tất cả" options={[{ value: 'no', label: 'Còn nợ', count: 12 }]} value={f} onValueChange={setF} />`, `multi` for several.
`<PickBar count={chon.size} total={tong} onAll={…} onNone={…}><Button>Duyệt</Button></PickBar>` shows itself when a row is ticked.
`<Fold title="Giảm giá, mã, điểm" says="chưa giảm">…</Fold>`: `says` tells what is inside, so most people never open it.
`<RowMenu items={[{ id: 'in', label: 'In lại', onSelect: … }]} />` at the end of a row; pressing it never opens the row.
More than six chips go in a `FilterMenu`.

**Period.** `<Period value={ky} onValueChange={setKy} />` with `useState(() => periodDays('month'))`.
One button that says the days ("Tháng này"), the usual ones one tap away, two dates typed as people write them (3/12).
Values are date keys, both days counted: `{ from: '2026-12-01', to: '2026-12-22' }`, exactly what a query takes.
`ids` offers fewer periods.
To step month by month through a report the kit's `PeriodFilter` stays.

**Tender, Keypad.** `<Tender bill={tong} given={dua} onGivenChange={setDua} label="Khách đưa" changeLabel="Thối lại" shortLabel="Còn thiếu" />`
The notes people really hand over are one tap away (`likelyCash`), the change is in big figures.
It only shows: what is recorded stays the bill.
`<Keypad label="Số tiền" value={so} onValueChange={setSo} />` is a number pad for a touch screen.

**ScanMany, Scanner.** A phone's camera that stays on: `<ScanMany onScan={async (ma) => (await nhan(ma)).ten} />`.
`onScan` answers with the name of what it found (said under the picture, with a high beep) and throws when the code is not known (low beep).
The person can turn "Quét liên tục" off: one code, and it closes. No camera, or not allowed: the same place takes a typed code.
`<Scanner>` is the picture without the button and the sheet.
One code into one field stays `ScanButton`.

**useScanAnywhere.** `useScanAnywhere((ma) => themVaoGio(ma))`, once on a screen that knows what a code means.
A hand scanner then works wherever the cursor is. What it typed into a note is taken out again and its Enter presses nothing.
A field that wants codes (`SearchPick`, or any with `data-scan`) keeps it, with "â, đ, ơ" from a Vietnamese typing tool put right.
`enabled={false}` while a camera panel or a sheet of its own listens.
Never twice on one screen.

**useCellKeys.** `const keys = useCellKeys((cells, left) => dien(cells))`, `<table {...keys}>`, and `data-cell={`${row}:${col}`}` on each field.
Enter saves and goes down one, Shift+Enter up, the arrows too.
A block copied from Excel fills the cells below: `cells` are `{ row, col, text }`, `left` is how many had no place (say so).
Read each text your own way: `parseDong` takes "150.000". Mark the wrong ones, keep the rest.
One value now and then is `InlineEdit`.

**WatchList, WatchRow.** `<WatchList title="Cần để ý" empty="Không có gì"><WatchRow icon={<Tag />} end="12" tone="warn" render={<Link to="/m/inv" />}>Sản phẩm sắp hết</WatchRow></WatchList>`
Every row opens the place that deals with it, and draws nothing while there is nothing to say.
Each row may read its own data and answer late; the list says `empty` when none drew.
For home and a manager's screen. One problem on one screen is a `Notice`.
`tone` colours the short figure alone.

**SearchSelect and ⌘K** put the best answer first: an exact code, then a name that starts with the words. Nothing to do in a screen.

**CommandPalette.** The command palette (⌘K): it opens on the person's own work, and finds and starts anything from the keyboard. Rows can carry a line, a time and their own Yes and No; a group stands as rows, as faces or as drawn pictures; `last` is the way on that is always in sight.
`<CommandPalette given items={found} groups={{ 'Needs you': { look: 'tall', count: 29 }, People: { look: 'faces' } }} last={ask} starts={starts} query={words} onQueryChange={setWords} onSelect={open} onClose={shut} />`
Not for one long list in a form: that is `SearchSelect`.

## Rules every part keeps

- Colours, sizes and speeds come from `tokens/desk.css` through the `--sys-*` roles. No part writes a colour.
- 44 px to a thumb on a phone, nothing scrolls sideways, motion stops when the device asks for less.
- A part says its own few words (`parts/words.ts`, Vietnamese and English); every other word is the screen's.
- Anything over the page uses the browser's top layer, so no drawer or table cuts it off.
- `src/parts` has no shop in it, so it can go to another project as it is.
