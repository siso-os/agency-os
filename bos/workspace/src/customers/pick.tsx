// origin: a partner's screen, taken over as code and set on the box. The one way to say who a customer is, by name, phone or email: at the counter,
// in an order from a chat, on a quote. Somebody new is a name only, or a new line in the table of customers.
import { SourcePick } from './source.tsx'
import { isOwner } from '../base/line.ts'
import { useMemo, useState } from 'react'
import { Plus, UserRound } from 'lucide-react'
import { rank, SearchPick, type PickAnswer } from '@siso-blocks/bos/desk'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { words } from '../base/words.ts'
import { standsOf } from '../order-rules/index.ts'
import { fill } from '../till/said.ts'
import { useIndex, useAccountWords } from './accounts.tsx'
import { Owes } from './owes.tsx'
import { addBuyer, buyersOf, peopleTables } from './who.ts'
import './pick.css'

const useT = words(
  { find: 'Name, phone or email', only: 'Just “{q}”', add: 'Add “{q}” to the customers' },
  { find: 'Tên, số điện thoại hoặc email', only: 'Chỉ ghi “{q}”', add: 'Thêm “{q}” vào danh sách khách' },
)
export function PickBuyer({ onTake, autoFocus, seed = '' }: { onTake: (name: string, row?: string) => void; autoFocus?: boolean; /** What is known of them already, for somebody new. */ seed?: string }) {
  const box = useBox(), t = useT(), rows = useAll('row'), tables = useAll('table'), orders = useAll('order'), payments = useAll('payment'), bills = useAll('bill'), olds = useAll('openingDebt'), people = useMemo(() => buyersOf(box), [box, rows, tables])
  const stands = useMemo(() => standsOf(box), [box, orders, payments, bills, olds])
  const list = useMemo(() => people.map((one): PickAnswer => ({ value: one.id, label: one.name, codes: [one.phone.replace(/\D/g, ''), one.phone, one.email].filter(Boolean), hint: one.phone || one.email, ...(stands.has(one.id) ? { meta: <Owes stands={stands.get(one.id)!} at="end" quiet /> } : {}) })), [people, stands])
  const [source, setSource] = useState(''), seller = !isOwner(box.one('person', box.me))
  const index = useIndex(), a = useAccountWords(), answers = new Map(list.map(one => [one.value, one]))
  const exactMatches = (q: string) => index.lookup(q.trim() || seed).flatMap(id => answers.get(id) ?? [])
  const make = (q: string) => { const phone = /^[+\d][\d\s().-]{5,}$/.test(q) ? q : /^[+\d][\d\s().-]{5,}$/.test(seed) ? seed : '', had = exactMatches(phone || q); if (had.length) return; const row = addBuyer(box, { name: q, source, ...(phone ? { phone } : {}), ...(q.includes('@') ? { email: q } : {}) }); if (row) { setSource(''); onTake(q, row.id) } }
  return <SearchPick label={a.find} hideLabel placeholder={a.find} {...(autoFocus ? { autoFocus } : {})} minChars={0} find={(q) => { const hits = exactMatches(q); return hits.length ? hits : q.trim() ? rank(q, list, 30) : list.slice(0, 8) }} onPick={(one) => onTake(one.label, one.value)}
    foot={(q) => (exactMatches(q).length > 1 ? <p>{a.shared}</p> : q.trim() && !exactMatches(q).length && !exactMatches(seed).length ? <div className="ws-buyer-new"><Button variant="ghost" onClick={() => onTake(q.trim())}><UserRound aria-hidden="true" />{fill(t.only, { q: q.trim() })}</Button>{peopleTables(box).length ? <>{seller ? <SourcePick value={source} change={setSource} /> : null}<Button variant="ghost" disabled={seller && !source} onClick={() => make(q.trim())}><Plus aria-hidden="true" />{fill(t.add, { q: q.trim() })}</Button></> : null}</div> : null)} />
}
