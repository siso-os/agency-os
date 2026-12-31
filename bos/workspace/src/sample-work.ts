// origin: siso build. The hours, days off, agents and money of the made-up company. Nobody and nothing in it exists.
import type { Bill, Held, Job, Leave, Person, Shift, Week } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { dayKey } from './fields/values.ts'
import { HOUR, MINUTE, daysOn, minutesOf, mondayOf, weekId } from './time/hours.ts'

const day = (days: number, hour = 9, minute = 0) => daysOn(dayStart(Date.now()), days) + hour * HOUR + minute * MINUTE
const on = (days: number) => dayKey(day(days))
/** A working day so many of them from today, so nobody in here works or pays on a Sunday. */
const workday = (days: number) => { let at = day(0), left = Math.abs(days); while (left) { at = daysOn(at, Math.sign(days)); if (new Date(at).getDay() % 6) left-- } return dayKey(at) }

export const agents: Person[] = [
  { id: 'scout', icon: 'Compass:info', name: 'Scout', role: 'Reads, sums up, keeps tables tidy', boss: 'ines', team: 'Agents', email: '', access: 'member', presence: 'here', agent: true, budget: 6000 },
  { id: 'quill', icon: 'BookOpen:action', name: 'Quill', role: 'First versions and translations', boss: 'hana', team: 'Agents', email: '', access: 'member', presence: 'here', agent: true, budget: 9000 },
  { id: 'penny', icon: 'Receipt:ok', name: 'Penny', role: 'Checks bills, chases late ones', boss: 'tom', team: 'Agents', email: '', access: 'member', presence: 'here', agent: true, budget: 2500 },
]

/** Who works from when to when, and on what. Minutes wander a little, always the same way. */
const HABITS: [who: string, from: number, until: number, work: string[], now?: boolean][] = [
  ['ines', 8.2, 17.6, ['site', 'spring', 'portal', 'office'], true], ['tom', 9, 17.5, ['partners', 'hiring']], ['priya', 8, 16.8, ['portal', 'hiring', 'site'], true], ['marcus', 7.5, 16, ['office'], true], ['linh', 9, 18, ['fieldapp', 'site']], ['hana', 9.5, 18, ['spring', 'brand'], true], ['leo', 10, 18.7, ['site', 'portal'], true], ['amara', 8.5, 14.5, ['hiring', 'handbook']], ['noor', 9, 17, ['office'], true],
]
const shifts = (): Shift[] => {
  const now = Date.now(), monday = mondayOf(now), all: Shift[] = []
  HABITS.forEach(([who, from, until, work, here], h) => {
    for (let n = -14; n < 5; n++) {
      const start = daysOn(monday, n), wander = (k: number) => ((h * 7 + (n + 14) * 5 + k * 11) % 23) - 11
      if (new Date(start).getDay() % 6 === 0 || start > dayStart(now) || (who === 'linh' && start >= day(-1, 0)) || (who === 'marcus' && n === -3) || (who === 'tom' && start === dayStart(now)) || (who === 'noor' && start < day(-1, 0))) continue
      const today = start === dayStart(now), noon = start + 12.4 * HOUR + wander(2) * MINUTE, back = noon + (38 + wander(3)) * MINUTE, begins = start + from * HOUR + wander(1) * MINUTE, ends = start + until * HOUR + wander(4) * 2 * MINUTE
      const put = (part: Omit<Shift, 'id' | 'who'>) => all.push({ id: `${who} ${n} ${part.start}`, who, ...part })
      if (!today) { put({ start: begins, end: noon, on: work[(n + 14) % work.length] }); put({ start: back, end: ends, on: work[(n + 15) % work.length] }); continue }
      // Today goes as far as it has gone: those who are here have a clock that runs.
      if (now < begins + HOUR) { if (here) put({ start: now - (72 + h * 9) * MINUTE, on: work[0] }); continue }
      if (now < back + 20 * MINUTE) { if (here) put({ start: begins, on: work[0] }); else put({ start: begins, end: Math.min(now - 9 * MINUTE, noon), on: work[0] }); continue }
      put({ start: begins, end: noon, on: work[0] })
      if (here) put({ start: Math.max(back, now - (4 * 60 + h * 7) * MINUTE), on: work[1 % work.length] }); else put({ start: back, end: Math.min(ends, now - 9 * MINUTE), on: work[1 % work.length] })
    }
  })
  // Amara should be at the front desk by now, and is not (sample-rota.ts).
  return all.filter((one) => one.who !== 'amara' || one.start < dayStart(now))
}
const weeks = (all: Shift[]): Week[] => {
  const now = Date.now(), last = daysOn(mondayOf(now), -7), sum = (who: string) => minutesOf(all.filter((one) => one.who === who), last, daysOn(last, 7), now)
  return ([['ines', 'yes'], ['tom', 'yes'], ['marcus', 'yes'], ['priya', 'sent'], ['hana', 'sent'], ['leo', 'sent'], ['amara', 'back']] as const).map(([who, state], n) => ({ id: weekId(who, last), who, monday: dayKey(last), state, minutes: sum(who), at: day(-1, 16, n * 7), by: state === 'sent' ? undefined : who === 'marcus' ? 'priya' : who === 'amara' ? 'tom' : 'ines', why: state === 'back' ? 'Thursday is missing. Were you at the course?' : undefined }))
}
/** Days off start and end on working days: so many weeks from this one, from one weekday to another. */
const away = (weeks: number, from: number, until: number) => { const monday = daysOn(mondayOf(Date.now()), weeks * 7); return { from: dayKey(daysOn(monday, from)), until: dayKey(daysOn(monday, until)) } }
const leaves = (): Leave[] => ([
  ['ines', away(-24, 0, 11), 'holiday', 'yes'], ['ines', away(-9, 4, 4), 'other', 'yes', 'School play'], ['ines', away(5, 0, 4), 'holiday', 'yes', 'Skiing, if the snow comes'],
  ['linh', { from: on(-1), until: on(1) }, 'sick', 'yes'], ['leo', away(1, 1, 7), 'holiday', 'yes', 'Seoul'], ['hana', away(2, 0, 8), 'holiday', 'asked', 'Home for a wedding. Priya has my customers.'], ['tom', away(4, 2, 4), 'other', 'yes', 'Moving house'], ['amara', away(2, 3, 4), 'holiday', 'asked'], ['marcus', away(6, 0, 11), 'holiday', 'yes'],
] as const).map(([who, days, kind, state, note], n) => ({ id: `off${n}`, who, ...days, kind, state, note, at: day(-3 - n, 10), by: state === 'yes' ? (['linh', 'leo', 'marcus'].includes(who) ? 'priya' : 'ines') : undefined }))

const steps = (at: number, ...all: string[]): Job['steps'] => all.map((words, n) => ({ id: `s${n}`, words, state: n < at ? 'done' : n === at ? 'now' : 'todo' }))
const jobs = (): Job[] => {
  const now = Date.now(), ago = (minutes: number) => now - minutes * MINUTE, l = (id: string, by: string, at: number, words: string, did?: { words: string; ok?: boolean }[]) => ({ id, by, at, words, did })
  return [
    { id: 'j-late', agent: 'penny', title: 'Chase whoever is late', by: 'ines', at: ago(18), state: 'asks', cost: 38, steps: steps(3, 'Find invoices past their date', 'Read what was said to them last time', 'Write a reminder for each', 'Send them'),
      ask: { words: 'Send a reminder to Fjord Supply and Lantern Foods?', detail: 'Fjord is nine days late, Lantern four. Both paid within a day of a reminder last time.' },
      lines: [l('a', 'ines', ago(24), 'Chase whoever is late. Be kind to Lantern, they had a hard month.'), l('b', 'penny', ago(18), 'Two are late. I wrote to each in the tone you used in autumn, and left the word “overdue” out of the one for Lantern.\n- **Fjord Supply**, nine days: a short note with the invoice again\n- **Lantern Foods**, four days: the same, and an offer to split it in two', [{ words: 'Read 12 invoices' }, { words: 'Read 9 messages in Customers' }, { words: 'Wrote 2 reminders' }])] },
    { id: 'j-visits', agent: 'scout', title: 'Settle: The phone app lost two visits yesterday', by: 'ines', at: ago(9), state: 'done', cost: 6, on: { of: 'room', id: 'work', at: 'm-visits' }, steps: [], lines: [l('a', 'ines', ago(11), 'Settle: The phone app lost two visits yesterday'), l('b', 'scout', ago(9), 'Leo and Linh take Thursday for it, and Linh brings the phones.')] },
    { id: 'j-vi', agent: 'quill', title: 'The open day page in Vietnamese', by: 'hana', at: ago(41), state: 'running', cost: 112, on: { of: 'row', id: 'spring' }, steps: steps(3, 'Read the English page', 'Collect the words we always use', 'First version', 'Check names, dates and prices', 'Ask Linh to read it'),
      lines: [l('a', 'hana', ago(41), 'The open day page in Vietnamese, please. Linh will read it before it goes out.'), l('b', 'quill', ago(33), 'The first version is written. I kept “open day” as **ngày mở cửa**, the way the handbook has it. Checking the dates against the calendar now.', [{ words: 'Read the page and the handbook' }, { words: 'Kept 14 words the way you use them' }])] },
    { id: 'j-week', agent: 'scout', title: 'What customers said this week', by: 'ines', at: ago(6), state: 'running', cost: 21, on: { of: 'room', id: 'care' }, steps: steps(1, 'Read every message since Monday', 'Put them into heaps', 'Write one page'),
      lines: [l('a', 'ines', ago(6), 'What did customers say this week? One page, their own words where it matters.'), l('b', 'scout', ago(5), 'Reading now: 63 messages from 11 companies.', [{ words: 'Opened Customers' }])] },
    { id: 'j-old', agent: 'scout', title: 'Tasks nobody has touched for a month', by: 'priya', at: ago(3), state: 'waiting', cost: 0, steps: [], lines: [l('a', 'priya', ago(3), 'Find tasks nobody has touched for a month and ask whoever has them if they still matter.')] },
    { id: 'j-tidy', agent: 'scout', title: 'One company, twice in the table', by: 'hana', at: day(-1, 15, 20), state: 'done', cost: 46, steps: steps(3, 'Find companies with the same address', 'Compare them', 'Put them together'), made: [{ of: 'row', id: 'aldgate' }], lines: [l('a', 'hana', day(-1, 15, 2), 'I think Aldgate is in there twice.'), l('b', 'scout', day(-1, 15, 20), 'It was. Both are one now, with the newer phone number and all eleven messages.', [{ words: 'Compared 10 companies' }, { words: 'Put 2 rows together' }])] },
    { id: 'j-notes', agent: 'quill', title: 'Notes from Monday into tasks', by: 'priya', at: day(-1, 11, 40), state: 'done', cost: 64, steps: steps(2, 'Read the notes', 'Write a task for each promise'), made: [{ of: 'doc', id: 'monday' }], lines: [l('a', 'priya', day(-1, 11, 31), 'Turn what we promised on Monday into tasks.'), l('b', 'quill', day(-1, 11, 40), 'Five promises, five tasks, each with the person who said it.', [{ words: 'Made 5 tasks' }])] },
    { id: 'j-bank', agent: 'penny', title: 'Match the bank with what we paid', by: 'tom', at: day(-4, 10, 5), state: 'done', cost: 88, steps: steps(3, 'Read the statement', 'Match each line', 'List what is left'), lines: [l('a', 'tom', day(-4, 9, 40), 'Match last month at the bank with Spending.'), l('b', 'penny', day(-4, 10, 5), 'All but one: £38 on the 14th has no receipt.', [{ words: 'Matched 41 of 42 lines' }])] },
    { id: 'j-ads', agent: 'quill', title: 'Thirty job adverts', by: 'amara', at: day(-6, 14), state: 'stopped', cost: 730, steps: steps(1, 'Read the two roles', 'Write thirty versions'), lines: [l('a', 'amara', day(-6, 13, 30), 'Thirty versions of the job advert.'), l('b', 'amara', day(-6, 14), 'Stop there, four are enough.')] },
  ]
}

const bill = (n: number, way: Bill['way'], number: string, who: string, state: Bill['state'], sent: string, due: string, lines: [string, number, number][], part: Partial<Bill> = {}): Bill => ({ id: `b${n}`, way, number, who, state, sent, due, lines: lines.map(([words, count, price], k) => ({ id: `l${k}`, words, count, price: Math.round(price * 100) })), tax: way === 'in' ? '20' : '0', currency: 'USD', by: 'tom', at: day(-n), ...part })
/** Which company's row an invoice stands on. */
const OF: Record<string, string> = { 'Aldgate Studio': 'aldgate', Northline: 'northline', 'Orchard Clinic': 'orchard', 'Bluebird Travel': 'bluebird', 'Fjord Supply': 'fjord' }
const bills = (): Bill[] => {
  const back = (months: number, date: number) => { const at = new Date(); return dayKey(new Date(at.getFullYear(), at.getMonth() - months, date).getTime()) }, gone = (months: number, date: number) => ({ paid: back(months, date) }), /** So many days ago, and never before this month began. */ lately = (days: number) => [on(-days), back(0, 1)].sort()[1]!, thanks = { note: 'Common Bank, 12-34-56, 0091 2837. Please put the number on it. Thank you for working with us.' }
  return [
    bill(1, 'in', 'INV-0054', 'Northline', 'sent', workday(-3), workday(12), [['Customer portal, last part', 1, 7200], ['Training, two mornings', 2, 480]], { row: 'northline', email: 'sofia.lind@northline.example', address: '4 Quay House\nOslo 0150', ...thanks }),
    bill(2, 'in', 'INV-0053', 'Orchard Clinic', 'sent', workday(-8), workday(3), [['Booking page, first half', 1, 5600]], { row: 'orchard', email: 'ada.boateng@orchard.example', address: '18 Orchard Row\nBristol BS1 4TT', ...thanks }),
    bill(3, 'in', 'INV-0052', 'Bluebird Travel', 'sent', workday(-11), workday(4), [['Photographs, one day', 1, 1150], ['Pictures ready for print', 40, 12.5]], { row: 'bluebird', email: 'karim.haddad@bluebird.example', ...thanks }),
    bill(4, 'in', 'INV-0051', 'Lantern Foods', 'sent', on(-34), on(-4), [['Shop pages', 6, 420]], { row: 'lantern', email: 'mei.chen@lantern.example', address: '77 Dock Street\nLondon E1 8JP', ...thanks }),
    bill(5, 'in', 'INV-0050', 'Fjord Supply', 'sent', on(-39), on(-9), [['Site visits, three days', 3, 960], ['Travel, as spent', 1, 312.4]], { row: 'fjord', email: 'nils.berg@fjord.example', address: 'Bryggen 11\nBergen 5003', ...thanks }),
    bill(6, 'in', 'INV-0055', 'Cedar & Pine', 'draft', workday(0), workday(15), [['One look, first ideas', 1, 3400], ['Workshop with the team', .5, 1800]], { row: 'cedar', email: 'lucia.romano@cedar.example', ...thanks }),
    bill(7, 'out', 'HS-2291', 'Harbour Street rent', 'sent', on(-6), workday(5), [['Rent, one month', 1, 2850]], { yes: { by: 'ines', at: day(-5) } }), bill(8, 'out', '88-1204', 'Van hire', 'sent', on(-4), workday(8), [['Large van, two days', 2, 142]], { by: 'linh' }), bill(9, 'out', 'A-3391', 'Printer on the corner', 'sent', on(-2), workday(14), [['Cards, 500', 1, 186]], { by: 'marcus', yes: { by: 'priya', at: day(-1) } }), bill(10, 'in', 'INV-0056', 'Lantern Foods', 'draft', workday(0), workday(14), [['Shop, the second half', 1, 7400], ['Photographs, one day', 1, 800]], { by: 'hana', row: 'lantern', email: 'mei.chen@lantern.example', address: '77 Dock Street\nLondon E1 8JP', ...thanks }),
    ...([[5, 9400, 7900], [4, 12800, 8600], [3, 11200, 9900], [2, 16400, 10200], [1, 14900, 11800], [0, 13600, 8200]] as const).flatMap(([months, came, went], n) => [
      // The last two months came in week by week, as they do in life; before that two payments a month tell enough.
      ...(months > 1 ? [[.6, back(months, 16)], [.4, back(months, 21)]] as const : months ? [[.34, back(1, 5)], [.2, back(1, 12)], [.28, back(1, 19)], [.18, back(1, 26)]] as const : [[.24, lately(16)], [.31, lately(9)], [.45, lately(1)]] as const).map(([part, paid], k) =>
        bill(20 + n * 5 + k, 'in', `INV-00${[35, 37, 39, 41, 43, 47][n]! + k}`, ['Aldgate Studio', 'Bluebird Travel', 'Fjord Supply', 'Northline', 'Orchard Clinic'][(n + k) % 5]!, 'paid', back(months + 1, 20 + k), back(months, 18 + k), [['Work, as agreed', 1, came * part]], { paid, ...thanks })),
      bill(24 + n * 5, 'out', `P-${n + 1}`, 'Pay, rent and tools', 'paid', back(months, 1), back(months, 1), [['Everything that month', 1, went]], gone(months, 1)),
    ]),
  ]
}
export const work = (currency: string): Pick<Held, 'shift' | 'week' | 'leave' | 'job' | 'bill'> => { const shift = shifts(); return { shift, week: weeks(shift), leave: leaves(), job: jobs(), bill: bills().map((one) => ({ ...one, currency, ...(one.way === 'in' && !one.row ? { row: OF[one.who] } : {}) })) } }
