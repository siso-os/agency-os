// origin: siso build. Who writes: the row they are in our own tables, what they have not paid, what we do for them. Each is a way into
// the module it lives in, so nobody asks a customer what we should know.
import { useState } from 'react'
import { ArrowLeft, ArrowUpRight, Globe, Link2, Phone, Plus, Unlink, UserX } from 'lucide-react'
import { ContactFace } from '../base/bust.tsx'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { hrefOf, rowName } from '../base/links.ts'
import type { Field, Row, Table, Thread } from '../base/model.ts'
import { EditName } from '../base/parts.tsx'
import { Pop, PickList } from '../base/pop.tsx'
import { go, to, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { ChatWaits } from '../goods/wait.tsx'
import { minor } from '../money/sums.ts'
import { owesWords, owingOf } from '../order-rules/index.ts'
import { canOpen } from '../outside/asks.ts'
import { Value } from '../tables/fields.tsx'
import { dayWords, empty, isDone, makeRow, optionOf } from '../fields/values.ts'
import { Tag } from '../base/parts.tsx'
import { EraseDialog, useEraseWords, useMayErase } from '../people/erase.tsx'
import { contactIndex } from '../customers/who.ts'
import { shown } from '../base/phones.ts'
import { Bought } from './bought.tsx'
import { linked } from './threads.ts'
import { letBack } from './unwanted.ts'
import { WireMark } from './turns.tsx'

const useT = words(
  { back: 'The talk', name: 'Name', late: 'Late since', due: 'Due', owes: 'Not paid', make: 'Add to', find: 'It is somebody we know', same: 'Same number or address as somebody we know', is: 'This is {name}', other: 'It is somebody else we know', off: 'Not them', open: 'Open', call: 'Call', others: 'Also writes by', nobody: 'New here', page: 'Their page' },
  { back: 'Cuộc trò chuyện', name: 'Tên', late: 'Quá hạn từ', due: 'Hạn', owes: 'Chưa trả', make: 'Thêm vào', find: 'Là khách mình đã biết', same: 'Trùng số hoặc địa chỉ với khách mình đã biết', is: 'Đây là {name}', other: 'Là khách khác mình đã biết', off: 'Không phải người này', open: 'Mở', call: 'Gọi', others: 'Cũng nhắn qua', nobody: 'Khách mới', page: 'Trang riêng' },
)
/** Tables that hold people: those marked for customers, or any with a field for a number or an address. */
export const peopleTables = (tables: Table[]) => { const marked = tables.filter((one) => one.use === 'customers'); return (marked.length ? marked : tables.filter((one) => one.fields.some((field) => field.type === 'phone' || field.type === 'email'))).sort((a, z) => a.order - z.order) }
/** How to reach them: a number to press, or the name they go by. */
export function Reach({ thread }: { thread: Thread }) {
  const t = useT()
  return thread.who.phone ? <a className="ws-quiet" href={`tel:+${thread.who.phone}`} aria-label={`${t.call} ${shown(thread.who.phone)}`}><Phone aria-hidden="true" />{shown(thread.who.phone)}</a> : thread.who.handle ? <p>{thread.who.handle}</p> : null
}
export const Named = ({ thread }: { thread: Thread }) => { const box = useBox(), t = useT(); return <EditName value={thread.who.name} label={t.name} placeholder={t.name} onChange={(name) => { if (name.trim()) box.patch('thread', thread.id, { who: { ...thread.who, name: name.trim() } }) }} /> }
export function WhoPane({ thread }: { thread: Thread }) {
  const t = useT()
  return (
    <aside className="ws-inbox-who" aria-label={thread.who.name}>
      <a data-up="" className="ws-inbox-back" href={to('inbox', thread.id)}><ArrowLeft aria-hidden="true" />{t.back}</a>
      <header><span className="ws-on-wire"><ContactFace name={thread.who.name} src={thread.who.photo} size={52} /><WireMark wire={thread.wire} /></span><h2><Named thread={thread} /></h2>
        <Reach thread={thread} /></header>
      <Bought thread={thread} />
      <WhoRest thread={thread} />
    </aside>
  )
}
/** What we know of them, whoever they write to: who they are in our tables, what they have not paid, what we do for them. Of an account it names only the talks
 *  of that account. */
export function WhoRest({ thread }: { thread: Thread }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), tables = useAll('table'), rows = useAll('row'), row = rows.find((one) => one.id === thread.row && !one.bin), table = tables.find((one) => one.id === row?.table), known = peopleTables(tables)
  const [erasing, setErasing] = useState(false), mayErase = useMayErase(), e = useEraseWords()
  useAll('bill'); useAll('order'); useAll('payment'); useAll('openingDebt'); useAll('thread')
  const has = useHas(), owing = owingOf(box, row?.id), work = linked(box, row?.id), heaps = tables.flatMap((one) => { const some = work.filter((each) => each.table === one.id); return some.length ? [{ table: one, rows: some.map((each) => each.row).sort((a, z) => Number(isDone(one, a)) - Number(isDone(one, z))) }] : [] })
  const link = (id: string | undefined) => { if (id) letBack(box, thread); box.patch('thread', thread.id, { row: id }) }, others = box.all('thread').filter((one) => one.id !== thread.id && !!row && one.row === row.id && (!thread.desk || one.desk === thread.desk))
  const make = (into: Table) => { const first = into.fields[0]!, of = (type: Field['type']) => into.fields.find((one) => one.type === type), person = into.fields.find((one) => one !== first && one.type === 'text'); const made = makeRow(box, into, { [first.id]: thread.who.name, ...(person ? { [person.id]: thread.who.name } : {}), ...(of('phone') && thread.who.phone ? { [of('phone')!.id]: shown(thread.who.phone) } : {}), ...(of('email') && thread.who.handle?.includes('@') ? { [of('email')!.id]: thread.who.handle } : {}) }); link(made.id); go(...hrefOf(box, { of: 'row', id: made.id }).slice(2).split('/').map(decodeURIComponent)) }
  useAll('contactKey')
  const matches = !row && (thread.who.phone || thread.who.handle) ? contactIndex(box).lookup(thread.who.phone || thread.who.handle!) : []
  const facts = table ? table.fields.filter((field) => field !== table.fields[0] && !['sum', 'live', 'picture', 'file', 'long', 'link', 'phone', 'url'].includes(field.type) && !empty(row!.values[field.id])).slice(0, 5) : []
  return <>
    {row && table ? <section className="ws-they-are">
      <a href={hrefOf(box, { of: 'row', id: row.id })}><Glyph icon={table.icon} size={18} /><b>{rowName(box, row.id)}</b><ArrowUpRight aria-hidden="true" /></a>
      <dl>{facts.map((field) => <div key={field.id}><dt>{field.name}</dt><dd><Value table={table} row={row} field={field} plain /></dd></div>)}</dl>
    </section> : <section className="ws-they-new">
      {matches.length ? <><p>{t.same}</p>{matches.map(id => <button key={id} type="button" className="ws-do" onClick={() => link(id)}><Link2 aria-hidden="true" />{t.is.replace('{name}', rowName(box, id))}</button>)}</> : known[0] ? <button type="button" className="ws-do" data-quiet="" onClick={() => make(known[0]!)}><Plus aria-hidden="true" />{t.make} {known[0].name}</button> : null}
      {known.length ? <Pop label={t.find} align="end" trigger={<button type="button" className="ws-quiet"><Link2 aria-hidden="true" />{matches.length ? t.other : t.find}</button>}>{(close) => <PickList label={t.find} items={known.flatMap((one) => rows.filter((each) => each.table === one.id && !each.bin).map((each) => ({ id: each.id, label: rowName(box, each.id), line: one.fields.find((field) => field.type === 'text' && field !== one.fields[0]) ? String(each.values[one.fields.find((field) => field.type === 'text' && field !== one.fields[0])!.id] ?? '') : one.name, mark: <Glyph icon={one.icon} size={16} /> })))} onPick={(id) => { link(id); close() }} />}</Pop> : null}
    </section>}
    {owing.length ? <section><h3>{t.owes}</h3><ul className="ws-owes">{owing.map((one) => { const late = one.late || undefined, at = one.of === 'bill' ? has('money') && to('money', one.id) : one.of === 'order' ? has('orders') && to('orders', one.id) : has('debts') && to('debts', `${row!.id}|${one.currency}`), body = <><b>{minor(one.left, one.currency)}</b><span>{one.of === 'old' ? owesWords('old', lang) : one.number}</span><small>{late ? t.late : t.due} {dayWords(one.due)}</small></>; return <li key={`${one.id} ${one.due}`}>{at ? <a href={at} data-late={late}>{body}</a> : <div data-late={late}>{body}</div>}</li> })}</ul></section> : null}
    {heaps.map(({ table: of, rows: some }) => <section key={of.id}><h3>{of.name}</h3><ul className="ws-their-work">{some.slice(0, 6).map((one) => <li key={one.id}><a href={hrefOf(box, { of: 'row', id: one.id })} data-done={isDone(of, one) || undefined}><Glyph icon={of.icon} size={16} /><b>{rowName(box, one.id)}</b>{stateOf(of, one)}</a></li>)}</ul></section>)}
    {others.length ? <section><h3>{t.others}</h3><ul className="ws-their-work">{others.map((one) => <li key={one.id}><a href={to('inbox', one.id)}><WireMark wire={one.wire} /><b>{one.who.name}</b><Who person={people.get(one.whose ?? '')} size={20} /></a></li>)}</ul></section> : null}
    <ChatWaits thread={thread} />
    {canOpen(thread) && has('outside') ? <a className="ws-quiet" href={to('outside', 'mine', thread.id)}><Globe aria-hidden="true" />{t.page}</a> : null}
    {row ? <button type="button" className="ws-quiet ws-not-them" onClick={() => link(undefined)}><Unlink aria-hidden="true" />{t.off}</button> : null}
    {mayErase ? <><button type="button" className="ws-quiet" onClick={() => setErasing(true)}><UserX aria-hidden="true" />{e.erase}</button><EraseDialog of="thread" id={thread.id} name={thread.who.name} open={erasing} onOpen={setErasing} onDone={() => go('inbox')} /></> : null}
  </>
}
function stateOf(table: Table, row: Row) { const field = table.fields.find((one) => one.type === 'choice'); return <Tag choice={optionOf(field, row.values[field?.id ?? ''])} dot /> }
