// origin: a partner's screen, taken over as code and set on the box. Two pages for one customer: say which other page is theirs too, see which stays and
// what goes over, and join them.
import { useMemo, useState } from 'react'
import { ActionFoot, rank, SearchPick, type PickAnswer } from '@siso-blocks/bos/desk'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { go, words } from '../base/words.ts'
import { isDeputyOrOwner, samePerson } from '../base/line.ts'
import { owesLine } from '../order-rules/index.ts'
import { fill, numbered } from '../till/said.ts'
import { wallSays, wallsOf } from '../trade/walls.ts'
import { fillsOf, join, movesOf, twinOf } from './join.ts'
import { useT } from './said.ts'
import { useCustomers, type Customer } from './use.ts'

import { canJoinPage, financial, mayPutAway, pendingJoin } from './join-rules.ts'

const useJoinWords = words(
  { safe: 'Safe to join now. You can split these records again.', final: 'An approved join cannot be undone.', missing: 'Another owner or a deputy must approve this join.', pending: 'A join is already awaiting approval.', stale: 'The records changed. Compare them again.', order: 'Orders or quotes', bill: 'Invoices', openingDebt: 'Opening balances', accord: 'Agreements', repeat: 'Recurring bills', offset: 'Debt offsets', owed: 'Balance owed' },
  { safe: 'Có thể gộp ngay và tách lại sau.', final: 'Không thể tách sau khi duyệt gộp.', missing: 'Cần một chủ hoặc phó khác duyệt việc gộp.', pending: 'Đã có đề nghị gộp đang chờ duyệt.', stale: 'Hồ sơ đã thay đổi. Hãy so sánh lại.', order: 'Đơn hàng hoặc báo giá', bill: 'Hoá đơn', openingDebt: 'Số dư đầu kỳ', accord: 'Thoả thuận', repeat: 'Hoá đơn định kỳ', offset: 'Cấn trừ', owed: 'Còn nợ' },
)
export function JoinUp({ one, compare }: { compare?: string; one: Customer }) {
  const box = useBox(), t = useT(), j = useJoinWords(), { groups, lang } = useHouse(), { toast } = useToast(), { list } = useCustomers(), people = useAll('person')
  useAll('deed'); useAll('offset'); useAll('accord'); useAll('repeat'); useAll('openingDebt')
  const [failed, setFailed] = useState(false)
  const [other, setOther] = useState(() => compare ?? twinOf(box, one.table, one.row)?.id), [stays, setStays] = useState<string>(), [asked, setAsked] = useState('')
  const others = useMemo(() => list.filter((each) => each.id !== one.id && each.table.id === one.table.id), [list, one]), pick = useMemo(() => others.map((each): PickAnswer => ({ value: each.id, label: each.name, codes: [each.phone.replace(/\D/g, ''), each.phone, each.email].filter(Boolean), hint: each.phone || each.email })), [others])
  const two = others.find((each) => each.id === other)
  if (!two) return <SearchPick label={t.joinWho} placeholder={t.find} autoFocus minChars={0} find={(q) => (q.trim() ? rank(q, pick, 30) : pick.slice(0, 8))} onPick={(each) => setOther(each.value)} />
  const both = [one, two], keep = both.find((each) => each.id === stays) ?? (two.known.times > one.known.times ? two : one), gone = keep === one ? two : one, moves = movesOf(box, gone.id), fills = fillsOf(box, one.table, keep.row, gone.row)
  const bosses = people.filter((each) => isDeputyOrOwner(box, each) && mayPutAway(box, each, gone.row) && each.id !== box.me && !samePerson(each, box.one('person', box.me))).map((each) => each.name), blockers = financial(box, gone.id), waits = !!blockers.length
  const blocked = pendingJoin(box, keep.id, gone.id) ? j.pending : !both.every(each => canJoinPage(box, box.me, each.row)) ? t.readonly : waits && !bosses.length ? j.missing : ''
  const some = (n: number, single: string, many: string) => (n ? [n === 1 ? single : fill(many, { n: numbered(n) })] : [])
  const over = [...some(moves.orders, t.oneOrder, t.manyOrders), ...some(moves.bills, t.oneBill, t.manyBills), ...some(moves.talks, t.oneTalk, t.manyTalks)], takes = one.table.fields.filter((field) => field.id in fills).map((field) => field.name)
  // What one page of the two is to others: said before, and asked, for it cannot be seen on the page.
  const wall = wallsOf(box, keep.id, gone.id, box.me), means = [...(wall.hides ? [fill(t.joinHides, { hidden: wall.hides === 'keep' ? gone.name : keep.name, name: wall.hides === 'keep' ? keep.name : gone.name })] : []), ...(wall.group ? [fill(t.joinGroup, { name: keep.name, group: groups?.find((each) => each.id === wall.group)?.name ?? '' })] : []), ...(wall.partner ? [fill(t.joinShare, { gone: gone.name, name: keep.name })] : [])], sure = asked === `${keep.id} ${gone.id}`
  const go2 = () => { if (means.length && !sure) return setAsked(`${keep.id} ${gone.id}`); if (!join(box, one.table, keep.row, gone.row, sure)) return setFailed(true); if (!waits) toast({ type: 'success', title: fill(t.joinDone, { name: keep.name }) }); go('customers', waits ? one.id : keep.id) }
  return (
    <div className="ws-cust-form">
      <p className="ws-cust-line">{t.joinWhich}</p>
      <ul className="ws-cust-rows" role="radiogroup" aria-label={t.joinWhich}>{both.map((each) => <li key={each.id}><button type="button" role="radio" aria-checked={each === keep} onClick={() => setStays(each.id)}>
        <Two who={each.name} top={each.name} under={[each.phone, each.known.times === 1 ? t.deal_ : fill(t.deals_, { n: numbered(each.known.times) }), owesLine(each.known.stands, lang)].filter(Boolean).join(' · ')} />{each === keep ? <span className="ws-cust-stays">{t.stays}</span> : null}</button></li>)}</ul>
      <p className="ws-cust-line">{over.length ? fill(t.goesOver, { what: over.join(', '), name: keep.name }) : fill(t.nothingOver, { name: gone.name })}{takes.length ? ` ${fill(t.takesToo, { what: takes.join(', ') })}` : ''}</p>
      <p className="ws-cust-line">{waits ? [...blockers.map(of => j[of]), ...(gone.known.owes.size ? [j.owed] : []), j.final].join(' · ') : j.safe}</p>
      {blocked || failed ? <p role="alert">{blocked || j.stale}</p> : null}
      {waits && bosses.length ? <p className="ws-cust-line">{fill(t.joinWaits, { who: bosses.join(', ') })}</p> : null}
      {wall.stop ? <p className="ws-cust-line" role="alert">{wallSays(wall.stop, lang)}</p> : means.length ? <p className="ws-cust-line" role={sure ? 'alert' : undefined}>{means.join(' ')}{sure ? <b> {t.joinSure}</b> : null}</p> : null}
      <ActionFoot stick><Button type="button" variant="outline" onClick={() => { setOther(undefined); setStays(undefined) }}>{t.joinOther}</Button><Button type="button" disabled={!!wall.stop || !!blocked} onClick={go2}>{sure ? t.joinYes : waits ? t.joinAsk : t.joinDo}</Button></ActionFoot>
    </div>
  )
}
