// origin: siso build. What the made-up company's agents did in the last day, and what they wait for a yes to. Each deed holds the real
// thing as it was and as it is, so in the sample too one press takes it back.
import { dayStart } from './base/words.ts'
import { inItsOwn } from './sample-brand.ts'
import { hireDesk } from './sample-hire.ts'
import { dayKey } from './fields/values.ts'
import type { Change, Day, Deed, Doc, Row, Held, Kind, Kinds } from './base/model.ts'

const MINUTE = 60_000
export function deeds(held: Held): Deed[] {
  const now = Date.now(), all: Deed[] = [], one = <K extends Kind>(of: K, id: string) => (held[of] as Kinds[K][] | undefined)?.find((each) => (each as { id: string }).id === id)
  const change = (of: Kind, item: string, by: string, minutes: number, was: unknown, next: unknown): Change => ({ id: `${of}-${item}-${minutes}`, of, item, was: was as Change['was'], now: next as Change['now'], by, at: now - minutes * MINUTE })
  const did = (id: string, by: string, minutes: number, tool: string, changes: (Change | undefined)[], part: Partial<Deed> = {}) => { const some = changes.filter((each): each is Change => !!each); if (some.length) all.push({ id, by, at: now - minutes * MINUTE, tool, state: 'done', told: 'Done.', changes: some, ...part }) }
  /** The row as it is, and as it was with these values. */
  const row = (id: string, by: string, minutes: number, was: Record<string, unknown>) => { const is = one('row', id); return is ? change('row', id, by, minutes, { ...is, values: { ...is.values, ...was } }, is) : undefined }
  const made = (of: Kind, id: string, by: string, minutes: number) => { const is = one(of, id); return is ? change(of, id, by, minutes, null, is) : undefined }
  const cut = (id: string, by: string, minutes: number, last: number) => { const is = one('doc', id) as Doc | undefined; return is ? change('doc', id, by, minutes, { ...is, body: is.body.slice(0, -last) }, is) : undefined }

  const rows = held.row ?? [], tasks = rows.filter((each) => each.table === 'tasks'), firms = rows.filter((each) => each.table === 'companies'), spent = rows.filter((each) => each.table === 'spending')
  // The night: Scout goes through the tables.
  const fresh = ['t6', 't7', 't8', 't9', 't10']
  tasks.filter((each) => !fresh.includes(each.id)).forEach((each, n) => did(`d-kind-${each.id}`, 'scout', 612 - n * 4, 'put_rows', [row(each.id, 'scout', 612 - n * 4, { kind: [] })], { why: 'It had no kind, and the board is grouped by it.' }))
  firms.forEach((each, n) => did(`d-phone-${each.id}`, 'scout', 420 - n * 5, 'put_rows', [row(each.id, 'scout', 420 - n * 5, { phone: '' })], { why: 'The number is in their last mail.' }))
  const hello = (held.message ?? []).filter((each) => each.by === 'scout')
  hello.forEach((each) => did(`d-said-${each.id}`, 'scout', Math.max(4, Math.round((now - each.at) / MINUTE)), 'say', [made('message', each.id, 'scout', Math.round((now - each.at) / MINUTE))]))
  did('d-fjord', 'scout', 52, 'put_rows', [row('fjord', 'scout', 52, { stage: 'talk', last: (firms.find((each) => each.id === 'lantern')?.values.last) })], { why: 'Nils asked for an offer today, so it is more than talk now.' })
  did('d-done', 'scout', 31, 'put_rows', [row('portal', 'scout', 31, { state: 'doing', done: 74 })], { why: 'Leo closed the last open task. What is left is a check.', job: 'j-week' })
  // The morning: Quill writes.
  did('d-monday', 'quill', 1190, 'put_rows', fresh.map((id) => made('row', id, 'quill', 1190)), { why: 'Five promises in the notes from Monday, each with the person who made it.', job: 'j-notes' })
  did('d-customers', 'quill', 236, 'write_page', [cut('customers', 'quill', 236, 4)], { why: 'Hana asked for what we changed to stand under what was said.' })
  did('d-move', 'quill', 198, 'write_page', [cut('move', 'quill', 198, 5)])
  did('d-first', 'quill', 171, 'write_page', [cut('firstweek', 'quill', 171, 2)])
  const voice = one('doc', 'voice') as Doc | undefined
  if (voice) did('d-voice', 'quill', 143, 'write_page', [change('doc', 'voice', 'quill', 143, voice, { ...voice, body: [...voice.body.slice(0, -1), { ...(voice.body.at(-1) as object), content: [{ type: 'text', text: 'Use jargon, unless it is widely understood in the industry', styles: {} }] }] })], { state: 'back', said: { by: 'hana', at: now - 121 * MINUTE }, why: 'Shorter, and it covers more cases.' })
  did('d-plan', 'quill', 88, 'write_page', [cut('plan', 'quill', 88, 3)])
  // Penny: bills, all morning.
  spent.forEach((each, n) => did(`d-team-${each.id}`, 'penny', 300 - n * 3, 'put_rows', [row(each.id, 'penny', 300 - n * 3, { team: undefined })], { why: 'Matched with the line at the bank.' }))
  const draft = one('bill', 'b6'), rent = one('bill', 'b7')
  did('d-cedar', 'penny', 214, 'bill', [made('bill', 'b6', 'penny', 214)], { why: 'Lucia agreed to the first ideas and the workshop on Friday.', said: { by: 'tom', at: now - 190 * MINUTE } })
  if (rent) did('d-rent', 'penny', 126, 'bill', [change('bill', 'b7', 'penny', 126, rent, { ...rent, state: 'paid', paid: rent.due })], { state: 'no', why: 'There is money for it today.', said: { by: 'tom', at: now - 118 * MINUTE, words: 'Not before the first.' } })
  // What waits for somebody.
  if (draft) did('d-send', 'penny', 12, 'bill', [change('bill', 'b6', 'penny', 12, draft, { ...draft, state: 'sent' })], { state: 'asks', why: 'Tom has read it, and Lucia is waiting for it.' })
  const old = tasks.filter((each) => each.values.state === 'done').slice(0, 3)
  did('d-old', 'scout', 7, 'remove', old.map((each) => change('row', each.id, 'scout', 7, each, { ...each, bin: now })), { state: 'asks', why: 'They are done, and nobody has opened them for a month.' })
  did('d-hire', 'penny', 5, 'set_up', hireDesk('penny', now - 5 * MINUTE, dayStart(now), dayKey, held.house?.[0]?.currency ?? 'USD'), { state: 'asks', called: 'Hire desk', why: 'The cameras stand on the shelf four days out of five. Two customers asked to hire them.' })
  const house = held.house?.[0]
  if (house) did('d-look', 'penny', 3, 'set_up', [change('house', house.id, 'penny', 3, house, inItsOwn(house))], { state: 'asks', why: 'Hana has drawn our logo. The colour is out of it.' })
  // What came out of the talk about the phone app: Thursday is the next one there is.
  const app = one('row', 'fieldapp') as Row | undefined, thursday = dayStart(now) + (((4 - new Date(now).getDay() + 7) % 7) || 7) * 86_400_000, from = tasks[0]
  if (app && from) {
    const task: Row = { id: 't-phones', table: 'tasks', order: 0.5, values: { ...Object.fromEntries(Object.keys(from.values).map((key) => [key, undefined])), name: 'Bring both phones to Leo', state: 'todo', who: ['linh'], due: dayKey(thursday), project: ['fieldapp'] }, by: 'scout', at: now, made: now }
    const hours: Day = { id: 'd-app', title: 'Find the two lost visits', start: thursday + 10 * 3_600_000, end: thursday + 13 * 3_600_000, people: ['leo', 'linh', 'priya'], tone: 'warn', by: 'scout', place: 'Workshop' }
    did('d-app-state', 'scout', 11, 'put_rows', [change('row', 'fieldapp', 'scout', 11, app, { ...app, values: { ...app.values, state: 'doing' } })], { state: 'asks', why: 'Leo and Linh take it on.', job: 'j-visits' })
    did('d-app-day', 'scout', 10, 'plan', [change('day', hours.id, 'scout', 10, null, hours)], { state: 'asks', why: 'Priya: “Then Thursday is for this and nothing else.”', job: 'j-visits' })
    did('d-app-task', 'scout', 9, 'put_rows', [change('row', task.id, 'scout', 9, null, task)], { state: 'asks', why: 'Leo: “Bring the phone that did it.” Linh: “Both phones did it.”', job: 'j-visits' })
  }
  return all.sort((a, z) => a.at - z.at)
}
