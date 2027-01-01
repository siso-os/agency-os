// origin: siso build. Customers the made-up agency works for month after month: one that runs over soon, one that is over already, one with clips, one looked after, one that
// ends, one that hardly uses it. The hours on their tasks, the weeks somebody agreed to and the months that were sent, all counted from today.
import type { Bill, Field, Held, Row, Shift, Table, Week } from '../../base/model.ts'
import type { Monthly, MonthlyAsk, MonthlySent, MonthlyTerm } from '../../retainer/kinds.ts'
import { dayAfter, dayIn, fromWall, wallOf, zoneOf, HOUR } from '../../calendar/clock.ts'
import { newBill } from '../../money/sums.ts'
import { readyMonth } from '../../retainer/acts.ts'
import { firstOf, lastOf, monthAfter, monthOf, workDays, type Here } from '../../retainer/deal.ts'
import { mondayOn } from '../../rota/plan.ts'
import type { Agency } from './open.ts'
import { staffOf } from './staff.ts'

type Term = Pick<MonthlyTerm, 'unit' | 'many' | 'cents' | 'rest' | 'notice'> & Partial<Pick<MonthlyTerm, 'word' | 'more'>>
interface One { id: string; who: string; mail: string; whose: string; term: Term; crew?: Record<string, number>; /** Months it runs already. */ since: number; ends?: number; open?: true
  /** How much of a month's hours they use: the oldest month first, this one last, as it would be when it goes on so. */ uses: number[]; team: string[]
  jobs: [en: string, vi: string][]; way: [en: string, vi: string, who: string, due: number][]; unsent?: true; asks?: Omit<MonthlyAsk, 'id' | 'at'>[]; note?: [en: string, vi: string] }

export const retainerOf = (a: Agency): Held => {
  const { t, at, on, now } = a, staff = staffOf(a)
  const WHO: One[] = [
    { id: 'dance', who: 'Harbour Dance School', mail: 'office@harbourdance.example', whose: 'iris', term: { unit: 'hours', many: 2400, cents: 240_000, rest: 'once', more: 6_500, notice: 60 }, crew: { hugo: 6, leila: 3 }, since: 3, uses: [.86, .98, 1.1, 1.28], team: ['hugo', 'leila'], open: true,
      jobs: [['Film the Saturday classes', 'Quay lớp thứ Bảy'], ['Autumn timetable, new design', 'Lịch học mùa thu, thiết kế mới'], ['Letters to parents', 'Thư gửi phụ huynh'], ['Photos for the front door', 'Ảnh treo cửa trước']], way: [['Trailer for the open day', 'Phim giới thiệu ngày hội mở cửa', 'hugo', 5], ['Plan for the spring term', 'Kế hoạch học kỳ xuân', 'leila', 9]],
      asks: [{ words: t('Could you film the children’s show in the town hall? It is one evening.', 'Có thể quay buổi diễn của các bé ở nhà văn hóa không? Chỉ một buổi tối.'), many: 480, by: '' }], note: ['The Saturday film was watched more than anything before it. Next month we begin with the open day.', 'Phim lớp thứ Bảy được xem nhiều nhất từ trước đến nay. Tháng sau mình bắt đầu với ngày hội mở cửa.'] },
    { id: 'fern', who: 'Fern & Clay', mail: 'hello@fernandclay.example', whose: 'rosa', term: { unit: 'hours', many: 1200, cents: 110_000, rest: 'gone', more: 6_000, notice: 30 }, crew: { grace: 2 }, since: 3, uses: [.9, 1.05, .8, 1.6], team: ['grace'],
      jobs: [['Answer letters from listeners', 'Trả lời thư của người nghe'], ['New words for the tour page', 'Lời mới cho trang lưu diễn']], way: [['Programme for the spring evenings', 'Chương trình cho các đêm diễn mùa xuân', 'grace', 3]] },
    { id: 'north', who: 'Northline Cycles', mail: 'studio@northline.example', whose: 'iris', term: { unit: 'pieces', many: 12, word: t('clips', 'clip'), cents: 180_000, rest: 'gone', notice: 30 }, crew: { hugo: 5, clara: 2 }, since: 3, uses: [1, .92, 1, .8], team: ['hugo'], open: true,
      jobs: [['Morning ride', 'Chuyến đạp xe buổi sáng'], ['How to mend a tyre', 'Cách vá lốp xe'], ['The green bicycle', 'Chiếc xe đạp xanh'], ['Rain on the bridge', 'Mưa trên cầu'], ['Workshop in ninety seconds', 'Xưởng xe trong chín mươi giây'], ['A bell for every street', 'Tiếng chuông cho mỗi con phố'], ['Night lights', 'Đèn đêm'], ['Bram and the old frame', 'Bram và khung xe cũ'], ['Two wheels, one dog', 'Hai bánh xe, một chú chó'], ['First ride of the year', 'Chuyến đầu năm'], ['Chain, oil, patience', 'Xích, dầu, kiên nhẫn'], ['The long way home', 'Đường dài về nhà']], way: [['Summer trailer', 'Phim mùa hè', 'hugo', 2], ['Clip about helmets', 'Clip về mũ bảo hiểm', 'clara', 6]] },
    { id: 'owl', who: 'Night Owl Radio', mail: 'desk@nightowl.example', whose: 'tariq', term: { unit: 'care', many: 0, cents: 90_000, rest: 'gone', notice: 30 }, since: 3, uses: [.1, .1, .1, .1], team: ['mina'], jobs: [['Thank everybody who wrote', 'Cảm ơn mọi người đã viết thư'], ['Tidy the song wishes', 'Sắp xếp bài hát yêu cầu']], way: [] },
    { id: 'lune', who: 'Studio Lune', mail: 'hello@studiolune.example', whose: 'iris', term: { unit: 'hours', many: 1800, cents: 162_000, rest: 'saved', notice: 30 }, crew: { viktor: 2 }, since: 3, uses: [.7, .3, .35, .4], team: ['viktor'], ends: 45, unsent: true, jobs: [['Looks for three new partners', 'Tìm ba đối tác mới'], ['Calls with the spring brand', 'Gọi với nhãn hàng mùa xuân']], way: [['List of fairs in May', 'Danh sách hội chợ tháng Năm', 'viktor', 8]] },
  ]
  const tables = a.held.table!, tasks = tables.find((one) => one.use === 'tasks') ?? tables[0]!, state = tasks.fields.find((one) => one.type === 'choice')!.id, people = `ag-customers`
  const field = (id: string, name: string, type: Field['type'], more: Partial<Field> = {}): Field => ({ id, name, type, ...more }) as Field
  const customers = { id: people, name: t('Customers', 'Khách hàng'), one: t('customer', 'khách'), icon: 'Contact:action', order: tables.length + 1, fields: [field('name', t('Name', 'Tên'), 'text'), field('mail', 'Email', 'email')], views: [{ id: 'all', name: t('Everybody', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] }], by: 'iris', at: at(-120) } as Table
  const link = 'customer', table: Table[] = [{ ...tasks, fields: [...tasks.fields, field(link, t('Customer', 'Khách hàng'), 'link', { to: people })] }, customers]
  const row: Row[] = WHO.map((one, n) => ({ id: `ag-${one.id}`, table: people, order: n + 1, by: 'iris', at: at(-120), made: at(-120), values: { name: one.who, mail: one.mail } }) as Row), shift: Shift[] = [], week = new Map<string, Week>(), bill: Bill[] = []
  const held: Record<string, { id: string }[]> = { ...(a.held as Record<string, { id: string }[]>), table: [...tables.filter((one) => one.id !== tasks.id), ...table], row: [...(a.held.row ?? []), ...row], shift, week: [], deal: [] }
  const here = { all: (of: string) => held[of] ?? [], one: (of: string, id: string) => (held[of] ?? []).find((one) => one.id === id) } as unknown as Here
  const zone = zoneOf(here), today = dayIn(now, zone), this_ = monthOf(today), monday = mondayOn(today), busy = new Map<string, number>()
  const task = (id: string, who: string, name: string, of: string, is: 'doing' | 'done', due: string, done?: number) => { const one = { id, table: tasks.id, order: 100 + row.length, by: who, at: done ?? at(-2), made: at(-20), ...(done ? { done } : {}), values: { name, [state]: is, who: [who], due, [link]: [of] } } as Row; row.push(one) }
  /** Those of these days they were in. */
  const daysFor = (who: string, days: string[]) => { const theirs = days.filter((day) => staff.on(who, fromWall(wallOf(day) + 12 * HOUR, zone))); return theirs.length ? theirs : days }
  /** Behind what this person did that day already, in blocks somebody could have worked. */
  const clock = (id: string, who: string, day: string, minutes: number, on_: string) => {
    const key = `${who} ${day}`, hours = staff.on(who, fromWall(wallOf(day) + 12 * HOUR, zone)), from = busy.get(key) ?? Math.max(9 * HOUR, hours ? hours.from - fromWall(wallOf(day), zone) : 0), start = fromWall(wallOf(day) + from, zone), end = start + minutes * 60_000; if (!hours || end > now || from + minutes * 60_000 > 19 * HOUR) return
    busy.set(key, from + minutes * 60_000 + HOUR / 4); shift.push({ id, who, start, end, on: on_ })
    const first = mondayOn(day), its = `${who} ${first}`; if (first < dayAfter(monday, -7) && !week.has(its)) { const one = { id: its, who, monday: first, state: 'yes', minutes: 0, at: at(-3), by: 'yara' } as unknown as Week; week.set(its, one); held.week!.push(one) }
  }
  const deal = WHO.map((one): Monthly => {
    const id = `ag-deal-${one.id}`, from = firstOf(monthAfter(this_, -one.since)), whole = one.term.unit === 'hours' ? one.term.many : one.term.unit === 'care' ? 1200 : one.term.many
    for (const [n, part] of one.uses.entries()) {
      const month = monthAfter(this_, n - one.uses.length + 1), days = workDays(here, firstOf(month), lastOf(month)), gone = days.filter((day) => day < today), step = one.term.unit === 'pieces' ? 1 : 30, share = Math.round((whole * part * (days.length ? gone.length / days.length : 0)) / step) * step
      if (one.term.unit === 'pieces') { for (let k = 0; k < share; k++) { const who = one.team[k % one.team.length]!, theirs = daysFor(who, gone), day = theirs[Math.floor((k / share) * theirs.length)]!; task(`${id}-${month}-${k}`, who, t(...one.jobs[(k + n * 5) % one.jobs.length]!), `ag-${one.id}`, 'done', day, fromWall(wallOf(day) + 16 * HOUR, zone)) } continue }
      for (const [k, job] of one.jobs.entries()) { const last = gone.at(-1); if (last) task(`${id}-${month}-${k}`, one.team[k % one.team.length]!, t(...job), `ag-${one.id}`, month === this_ && k === 0 ? 'doing' : 'done', month === this_ && k === 0 ? on(4) : last, month === this_ && k === 0 ? undefined : fromWall(wallOf(gone[Math.floor(((k + 1) / one.jobs.length) * (gone.length - 1))]!) + 17 * HOUR, zone)) }
      for (let left = share, k = 0; left > 0 && k < 200; k++) { const size = Math.min(left, [150, 120, 180, 90][k % 4]!), who = one.team[k % one.team.length]!, theirs = daysFor(who, gone), day = theirs[(k * 3) % theirs.length]!; clock(`${id}-${month}-s${k}`, who, day, size, `${id}-${month}-${k % one.jobs.length}`); left -= size }
    }
    for (const [n, [en, vi, who, due]] of one.way.entries()) task(`${id}-way-${n}`, who, t(en, vi), `ag-${one.id}`, 'doing', on(due))
    // What reads links keeps them by the list they came from: the whole of it is there before a month is counted.
    held.row = [...(a.held.row ?? []), ...row]
    let made: Monthly = { id, who: one.who, row: `ag-${one.id}`, whose: one.whose, terms: [{ id: `${id}-t`, from, ...one.term, by: 'iris', at: at(-100) }], ...(one.crew ? { crew: one.crew } : {}), aside: [], months: [], asks: (one.asks ?? []).map((each, n) => ({ id: `${id}-ask-${n}`, ...each, at: at(-1, 15) })), ...(one.ends ? { ends: { day: on(one.ends), by: 'iris', at: at(-30) } } : {}), key: `agreed-work-sample-${one.id}`, ...(one.open ? { open: true as const } : {}), by: 'iris', at: at(-100) }
    for (let month = monthOf(from); month < (one.unsent ? monthAfter(this_, -1) : this_); month = monthAfter(month)) {
      const ready = readyMonth(here, made, month, now); if (typeof ready === 'string') break
      const sent = fromWall(wallOf(dayAfter(lastOf(month), 1)) + 10 * HOUR, zone), latest = month === monthAfter(this_, -1), paid = { id: `${id}-bill-${month}`, who: one.who, row: `ag-${one.id}`, lines: [{ id: `${id}-bill-${month}-1`, words: t('Agreed work', 'Việc theo thỏa thuận'), count: 1, price: ready.figures.cents }, ...(ready.figures.extra ? [{ id: `${id}-bill-${month}-2`, words: t('More than agreed', 'Làm thêm'), count: 1, price: ready.figures.extra }] : [])], state: latest ? 'sent' as const : 'paid' as const, sent: dayIn(sent, zone), due: dayAfter(dayIn(sent, zone), 30), at: sent, ...(latest ? {} : { paid: dayAfter(dayIn(sent, zone), 12) }) }
      bill.push({ ...newBill([...(a.held.bill ?? []), ...bill], 'in', a.currency, 'bruno', paid), id: paid.id })
      const its: MonthlySent = { id: `${id}-${month}`, ...ready.figures, ...(one.note && latest ? { note: t(...one.note) } : {}), bill: paid.id, by: one.whose, at: Math.min(sent, now) }; made = { ...made, open: true, months: [...made.months, its] }
    }
    held.deal!.push(made); return made
  })
  return { table, row, shift, week: [...week.values()], deal, bill }
}
