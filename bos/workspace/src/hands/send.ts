// origin: siso build. Papers for agents: an invoice, a quote, an order or a page goes to somebody as a link. It is the letter a person
// makes on the paper's own page, and it leaves once somebody said yes (`opensUp`). How it went stands where the thing itself is opened.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Kind, Letter, Thread } from '../base/model.ts'
import { theirName, theirs } from '../base/theirs.ts'
import { fold } from '../base/words.ts'
import { billSum } from '../base/bill-sum.ts'
import { isOpen, isOver } from '../doors/keys.ts'
import { asSent, changed, lettersOf, send, SIGNED } from '../print/letters.ts'
import { kindsOf, paperOf } from '../print/papers.ts'
import { picturesOf } from '../print/sheet.ts'
import { dayKey } from '../fields/values.ts'
import { addressOf, Wrong } from './names.ts'

type On = Letter['on']['of']
const ON: Partial<Record<Kind, On>> = { bill: 'bill', order: 'order', doc: 'doc' }, HOLDS = 30 * 86_400_000
const line = (one: Letter) => `${one.sheet.title} went to ${theirName(one.who)} ${dayKey(one.at)}${one.opened ? `, opened ${one.opened.many === 1 ? 'once' : `${one.opened.many} times`}, last ${dayKey(one.opened.last)}` : ', not opened yet'}${one.signed ? `, signed by ${theirs(one.signed.name)} ${dayKey(one.signed.at)}` : isOver(one, dayKey(Date.now())) ? `, its last day was ${one.until}` : one.sign ? ', not signed yet' : ''}. Its link, on the address of this workspace: /o/${one.key}`
/** Under what is opened: which papers of it are out, and how they went. */
export function wentOut(box: Box, what: unknown): string {
  const [kind, id = ''] = addressOf(String(what ?? '')) ?? [], of = kind && ON[kind]
  return of ? lettersOf(box, of, id).filter(isOpen).map((one) => `\n${line(one)}`).join('') : ''
}
interface To { who: string; email?: string; row?: string; thread?: string }
const byTalk = (one: Thread): To => ({ who: one.who.name, thread: one.id, ...(one.row ? { row: one.row } : {}), ...(one.who.handle?.includes('@') ? { email: one.who.handle } : {}) })
function whoIs(box: Box, said: string): To {
  const [of, id] = addressOf(said) ?? [], row = of === 'row' ? box.one('row', id) : undefined, thread = of === 'thread' ? box.one('thread', id) : undefined
  if ((of === 'row' && !row) || (of === 'thread' && !thread)) throw new Wrong(`There is no ${said}. It may have been taken away.`)
  if (row) { const field = box.one('table', row.table)?.fields.find((one) => one.type === 'email' && row.values[one.id]); return { who: rowName(box, row.id), row: row.id, ...(field ? { email: String(row.values[field.id]) } : {}) } }
  const named = thread ? [thread] : box.all('thread').filter((one) => fold(one.who.name) === fold(said))
  if (named.length > 1) throw new Wrong(`“${said}” could be ${named.map((one) => `thread/${one.id}`).join(', ')}. Say which.`)
  return named[0] ? byTalk(named[0]) : { who: said }
}
export function sendPaper(box: Box, given: Record<string, unknown>): string {
  const text = (value: unknown) => String(value ?? '').trim(), what = text(given.what), [named, id = ''] = addressOf(what) ?? [], of = named && ON[named], today = dayKey(Date.now())
  if (!of || !box.one(of, id)) throw new Wrong(of ? `There is no ${what}. It may have been taken away.` : 'Say which by its address: order/…, bill/… or page/….')
  const kinds = kindsOf(box, of, id), asked = text(given.paper).toLowerCase(), kind = asked && of !== 'doc' ? kinds.find((one) => one === asked) : kinds[0]
  if (!kind) throw new Wrong(kinds.length ? `${what} can go out as ${kinds.join(', ')}.` : `There is no paper of ${what}.`)
  const bill = of === 'bill' ? box.one('bill', id) : undefined, order = of === 'order' ? box.one('order', id) : undefined, billed = bill ?? (order && (box.linked?.('bill', 'order', order.id) ?? box.all('bill')).find((one) => one.order === order.id)), said = text(given.to)
  const to: To = said ? whoIs(box, said) : { who: bill?.who ?? order?.who ?? '', ...(billed?.email ? { email: billed.email } : {}), ...(bill?.row ?? order?.row ? { row: (bill?.row ?? order?.row)! } : {}) }
  if (!to.who.trim()) throw new Wrong('Say to whom: thread/…, row/… or a name.')
  if (bill && billSum(bill).all <= 0) throw new Wrong('There is nothing to pay on it yet.')
  const until = text(given.until) || (kind === 'quote' ? dayKey(Date.now() + HOLDS) : '')
  if (until && (!/^\d{4}-\d{2}-\d{2}$/.test(until) || dayKey(Date.parse(`${until}T12:00`)) !== until)) throw new Wrong(`“${until}” is not a day. Write it as 2026-12-24.`)
  if (until && until < today) throw new Wrong(`${until} is over.`)
  if (given.sign === true && !SIGNED.has(kind)) throw new Wrong(`Nobody signs ${kind === 'invoice' ? 'an' : 'a'} ${kind}. Send it to be read.`)
  const sign = typeof given.sign === 'boolean' ? given.sign : kind === 'quote' || kind === 'doc', had = lettersOf(box, of, id).find((one) => one.sheet.kind === kind && !one.off && !isOver(one, today))
  if (had && fold(had.who) === fold(to.who) && !changed(box, had)) throw new Wrong(`They have it as it stands: ${line(had)}`)
  if (bill?.state === 'draft') box.patch('bill', id, asSent(box.one('house', 'house')!))
  const wish = { of, id, kind, ...(until ? { until } : {}) }, sheet = paperOf(box, wish)
  // What they see has to stay as it is, and a picture from somewhere else may be another one tomorrow. A person's page keeps it first.
  if (sheet && picturesOf(sheet).some((url) => /^https?:/.test(url))) throw new Wrong(`Its pictures lie on another website. A person sends this one: #/print/${of}/${id}`)
  const made = send(box, { ...wish, ...to, sign, ...(had && !had.signed ? { instead: had.id } : {}) }, Date.now(), sheet)
  if (typeof made === 'string') throw new Wrong(made === 'heavy' ? 'This is too long to send as a link.' : 'There is nothing on this page yet.')
  return `Sent ${made.sheet.title} to ${made.who}, to ${sign ? 'sign' : 'read'}${until ? ` until ${until}` : ''}\nOnce it is out, open ${what} gives its link and how it went.`
}
