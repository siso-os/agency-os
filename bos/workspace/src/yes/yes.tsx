// origin: siso build. A yes from the boss: the queue of what waits for yours (`queue.tsx`), what was said, and the sentences that decide what
// has to be asked at all.
import { Plus } from 'lucide-react'
import { Bits, Says } from '../agents/deed.tsx'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { Do } from '../base/do.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { Pop, PickList } from '../base/pop.tsx'
import { to, when, words } from '../base/words.ts'
import { isDeputyOrOwner, isOwner } from '../base/line.ts'
import { ApprovalMeter } from './meter-view.tsx'
import Queue from './queue.tsx'
import { GATE_KINDS, addGate, draftOf, type GateKind } from './ready.ts'
import { MARK, Sentences } from './sentences.tsx'
import './yes.css'

const useT = words(
  { title: 'Approvals', waits: 'Waiting', said: 'Answered', meter: 'Meter', rules: 'What needs a yes', make: 'Ask for a yes when …', never: 'Nobody has asked for a yes yet', saidYes: 'said yes', saidNo: 'said no', took: 'took it back',
    k_send: 'An invoice goes out', k_cancel: 'An invoice that went out is cancelled', k_refund: 'Money goes back to a customer', k_off: 'A confirmed order is cancelled', k_change: 'Something in a table is changed', k_new: 'A row is added to a table', k_gone: 'A row is taken out of a table', k_rights: 'Somebody may do more, or less' },
  { title: 'Duyệt', waits: 'Đang chờ', said: 'Đã trả lời', meter: 'Đo lường', rules: 'Việc cần duyệt', make: 'Cần duyệt khi …', never: 'Chưa ai xin duyệt việc gì', saidYes: 'đã duyệt', saidNo: 'từ chối', took: 'đã rút lại',
    k_send: 'Gửi hoá đơn', k_cancel: 'Huỷ hoá đơn đã gửi', k_refund: 'Trả lại tiền cho khách', k_off: 'Huỷ đơn đã xác nhận', k_change: 'Sửa gì đó trong một bảng', k_new: 'Thêm dòng vào một bảng', k_gone: 'Bỏ dòng khỏi một bảng', k_rights: 'Đổi quyền của ai đó' },
)
const TABS = [undefined, 'said', 'meter', 'rules'] as const
export default function Yes({ path: [at] }: { path: string[] }) {
  const t = useT(), box = useBox(), me = useMe(), owner = isOwner(me), canMeter = isDeputyOrOwner(box, me), tab = TABS.find((one) => one === at)
  const navTabs = canMeter ? TABS : ([undefined, 'said', 'rules'] as const)
  if (!tab) return <Queue at={at} />
  return (
    <div className="ws-sheet ws-yes">
      <Head title={t.title} act={tab === 'rules' && owner ? <Pop label={t.make} align="end" trigger={<Do icon={<Plus aria-hidden="true" />} label={t.make} />}>{(close) => <PickList label={t.make} find={false} items={GATE_KINDS.map((one) => ({ id: one, label: t[`k_${one}`], mark: <MARK of={one} size={30} /> }))} onPick={(kind) => { addGate(box, draftOf(box, kind as GateKind)); close() }} />}</Pop> : null}><nav className="ws-two" aria-label={t.title}>{navTabs.map((one) => <a key={one ?? 'waits'} href={to('yes', one)} aria-current={tab === one ? 'page' : undefined}>{t[one ?? 'waits']}</a>)}</nav></Head>
      {tab === 'said' ? <Said /> : tab === 'meter' ? <ApprovalMeter /> : <Sentences />}
    </div>
  )
}

function Said() {
  const t = useT(), box = useBox(), { lang } = useHouse(), people = usePeople(), all = useAll('deed').filter((one) => one.state !== 'asks' && !!one.gates).sort((a, z) => (z.said?.at ?? z.at) - (a.said?.at ?? a.at)).slice(0, 80), first = (id?: string) => called(people.get(id ?? ''), lang)
  if (!all.length) return <Nothing scene="road-map" title={t.never} under />
  return <ul className="ws-yes-over">{all.map((one) => { const who = [...(one.yes ?? []).map((each) => each.by), ...(one.said ? [one.said.by] : [])].filter((id, n, all) => all.indexOf(id) === n); return (
    <li key={one.id} data-state={one.state}><a href={to('yes', one.id)}><Who person={people.get(one.by)} size={30} /><span><b><Says changes={one.changes} called={one.called} todo={one.state === 'no'} /></b><span className="ws-yes-bits"><Bits changes={one.changes} named /></span></span>
      <span className="ws-yes-answer"><b>{one.state === 'back' ? `${first(one.said?.by)} ${t.took}` : one.state === 'no' ? `${first(one.said?.by)} ${t.saidNo}` : `${who.map(first).join(', ')} ${t.saidYes}`}</b>{one.said?.words ? <small>{one.said.words}</small> : null}</span><time>{when(one.said?.at ?? one.at)}</time></a></li>) })}</ul>
}
