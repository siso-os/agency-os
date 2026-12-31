// origin: a partner's list of shares, its rules taken over and drawn in our hand. Who gets how much of what is sold, from a day on. The newest of its reach
// holds; ending one is a line of its own, so that a sale of last month still finds the share it was made under.
import { useState } from 'react'
import { Button, DateField, Field, Input, SegmentedControl, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer, MoreMenu, SearchSelect } from '@siso-blocks/bos/desk'
import { CircleX, Percent, Pencil, Undo2 } from 'lucide-react'
import { words } from '../base/words.ts'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { newId, type Share } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { toDay } from '../debts/say.ts'
import { CHANNELS } from '../order-rules/sales.ts'
import { isOwner, works } from '../base/line.ts'
import { openFrom, standing } from './run.ts'
import { daySays, fill, percentSays, scopeSays, typedBps, useMoney, useT } from './say.ts'
import { useScopes } from './use.ts'

const useCommission = words({
  invoice:'Client invoices only', author:'Invoice author', received:'Earned after full payment is recorded. A paid label alone does not count.',
  client:'Pay on invoice revenue before tax, excluding invoices linked to orders.', sales:'Sales (%)', trial:'Trial months (0–24)',
  trialNote:'Trial commission appears on the slip with zero payable.', owners:'Source owners', add:'Add a source', remove:'Remove source',
  source:'Source code', partner:'Marketing', paid:'Only split paid leads', first:'Choose a person', invalid:'Check the source, person, split and trial months.',
}, {
  invoice:'Chỉ hoá đơn khách hàng', author:'Người lập hoá đơn', received:'Chỉ tính khi đã ghi nhận đủ tiền. Đánh dấu đã trả là chưa đủ.',
  client:'Tính trên doanh thu trước thuế, trừ hoá đơn đã liên kết với đơn hàng.', sales:'Bán hàng (%)', trial:'Số tháng thử việc (0–24)',
  trialNote:'Hoa hồng thử việc hiện trên phiếu lương nhưng không chi trả.', owners:'Người phụ trách nguồn', add:'Thêm nguồn', remove:'Bỏ nguồn',
  source:'Mã nguồn', partner:'Tiếp thị', paid:'Chỉ chia khách từ quảng cáo trả phí', first:'Chọn một người', invalid:'Kiểm tra nguồn, người nhận, tỷ lệ chia và số tháng thử việc.',
})

export function Shares({ today, onChange }: { today: string; onChange: (id: string) => void }) {
  const box = useBox(), t = useT(), money = useMoney(), c = useCommission(), people = usePeople(), rules = useAll('share'), { kind } = useScopes(), shut = openFrom(box), now = standing(rules, today), later = rules.filter((one) => one.from > today)
  if (!now.length && !later.length) return <Nothing under scene="road-map" title={t.sharesNone} line={t.sharesLine} />
  const row = (one: Share, soon: boolean) => { const who = people.get(one.recipient ?? one.who ?? ''), scope = scopeSays(t, one, kind); return <li key={one.id}><span className="py-mark" aria-hidden="true">{who ? <Who person={who} size={40} /> : <Percent />}</span><span><b>{who?.name ?? (one.invoice ? c.author : t.everybody)}</b><small>{[one.invoice ? c.invoice : scope.length ? scope.join(', ') : t.allGoods, ...(one.owners?.length ? [c.owners + ' · ' + one.owners.length + ' · ' + (one.sales ?? 70) + '/' + (100 - (one.sales ?? 70))] : []), ...(one.trial ? [c.trial + ' · ' + one.trial] : []), one.earned ? t.ofEarnedLine : t.ofSoldLine, ...(one.steps ?? []).map((each) => fill(t.stepLine, { p: percentSays(each.bps), v: money(each.over) })), soon ? fill(t.starts, { d: daySays(one.from) }) : fill(t.since, { d: daySays(one.from) })].join(' · ')}</small></span><strong>{one.bps === undefined ? t.ended : percentSays(one.bps)}</strong>
    <MoreMenu label={t.more} items={[...(soon ? [] : [{ id: 'change', label: t.change, icon: <Pencil aria-hidden="true" />, onSelect: () => onChange(one.id) }, { id: 'end', label: t.end, icon: <CircleX aria-hidden="true" />, onSelect: () => { const { bps: _bps, steps: _steps, earned: _earned, ...left } = one; box.put('share', { ...left, id: newId(), from: today < shut ? shut : today, by: box.me, at: Date.now() }) } }]), ...(one.from >= shut ? [{ id: 'out', label: t.takeOut, icon: <Undo2 aria-hidden="true" />, onSelect: () => box.drop('share', one.id) }] : [])]} /></li> }
  return <section className="py-view py-shares"><p className="py-quiet">{t.most}</p>{now.length ? <ul>{now.map((one) => row(one, false))}</ul> : null}{later.length ? <><h2>{t.later}</h2><ul>{later.map((one) => row(one, true))}</ul></> : null}</section>
}
/** The button at the top, and the drawer it opens. `open` is the one to change, or "new". */
export function SetShare({ open, onOpen }: { open: string | null; onOpen: (id: string | null) => void }) {
  const t = useT(), box = useBox(), [last, setLast] = useState(open); if (open && open !== last) setLast(open)
  return <><Do icon={<Percent aria-hidden="true" />} label={t.setShare} onClick={() => onOpen('new')} /><Drawer open={!!open} onClose={() => onOpen(null)} title={t.setShare} closeLabel={t.close}>{last ? <Form key={last} was={box.one('share', last)} onDone={() => onOpen(null)} /> : null}</Drawer></>
}
const ALL = '*'
function Form({ was, onDone }: { was: Share | undefined; onDone: () => void }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), { toast } = useToast(), { kinds, groups } = useScopes(), shut = openFrom(box), people = useAll('person').filter((one) => works(one) && (one.id !== box.me || isOwner(one))), today = toDateKey(new Date()), text = (bps: number | undefined) => (bps === undefined ? '' : String(bps / 100))
  const [who, setWho] = useState(was?.who ?? ALL), [channel, setChannel] = useState(was?.channel ?? ALL), [group, setGroup] = useState(was?.group ?? ALL), [kind, setKind] = useState(was?.kind ?? ALL), [percent, setPercent] = useState(text(was?.bps)), [earned, setEarned] = useState(!!was?.earned), [over, setOver] = useState(was?.steps?.[0] ? typedOf(was.steps[0].over, currency) : ''), [more, setMore] = useState(text(was?.steps?.[0]?.bps)), [from, setFrom] = useState(today < shut ? shut : today)
  const c = useCommission(), owner = isOwner(box.one('person',box.me))
  const [invoice,setInvoice] = useState(!!was?.invoice), [recipient,setRecipient] = useState(was?.recipient ?? ALL)
  const [trial,setTrial] = useState(String(was?.trial ?? 0)), [sales,setSales] = useState(String(was?.sales ?? 70))
  const [owners,setOwners] = useState(was?.owners ?? []), [paid,setPaid] = useState(!was?.allSources)
  const options = people.map(one => ({ value:one.id,label:one.name }))
  const update = (i: number, change: Partial<(typeof owners)[number]>) => setOwners(owners.map((o,n) => n === i ? { ...o,...change } : o))
  const valid = /^\d+$/.test(trial) && +trial <= 24 && (!owners.length || (/^\d+$/.test(sales) && +sales <= 100 &&
    owners.every(one => one.source.trim() && one.who) && new Set(owners.map(one => one.source.trim().toLowerCase())).size === owners.length))
  const bps = typedBps(percent), least = typedCents(over, currency), then = typedBps(more), ready = valid && bps !== undefined && bps > 0 && from >= shut, pick = (label: string, all: string, value: string, set: (value: string) => void, options: { value: string; label: string }[]) => (options.length ? <SearchSelect label={label} value={value} onValueChange={(to) => set(to ?? ALL)} options={[{ value: ALL, label: all }, ...options]} /> : null)
  const keep = () => {
    if (!ready) return
    box.put('share', { id:newId(),from,bps,by:box.me,at:Date.now(),
      ...(invoice ? { invoice:true as const,...(recipient === ALL ? {} : { recipient }) } : {
        ...(who === ALL ? {} : { who }), ...(channel === ALL ? {} : { channel }), ...(group === ALL ? {} : { group }),
        ...(earned ? { earned:true as const } : {}),
      }),
      ...(kind === ALL ? {} : { kind }), ...(+trial ? { trial:+trial } : {}),
      ...(owners.length ? { owners,sales:+sales,...(paid ? {} : { allSources:true as const }) } : {}),
      ...(least && then !== undefined ? { steps:[{ over:least,bps:then }] } : {}),
    })
    toast({ type:'success',title:t.kept })
    onDone()
  }
  return (
    <div className="py-form">
      <p className="py-quiet">{c.received}</p>
      {owner ? <label><input type="checkbox" checked={invoice} onChange={e => setInvoice(e.target.checked)} /> {c.invoice}</label> : null}
      {invoice ? pick(t.whoGets,c.author,recipient,setRecipient,options) : pick(t.whoGets,t.everybody,who,setWho,options)}
      <div className="py-pair"><Field label={t.percent}>{(props) => <Input {...props} inputMode="decimal" value={percent} onChange={(event) => setPercent(event.target.value)} />}</Field><DateField label={t.from} value={toDay(from)} onChange={(date) => date && setFrom(toDateKey(date))} /></div>
      {from < shut ? <p className="py-quiet">{fill(t.notBefore, { d: daySays(shut) })}</p> : null}
      {invoice ? <p className="py-quiet">{c.client}</p> : <>
      {owner ? <SegmentedControl label={t.ofWhat} value={earned ? 'earned' : 'sold'} onValueChange={(to) => setEarned(to === 'earned')} options={[{ value: 'sold', label: t.ofSold }, { value: 'earned', label: t.ofEarned }]} /> : null}
      {pick(t.goods, t.allGoods, group, setGroup, groups)}
      {pick(t.where, t.everywhere, channel, setChannel, CHANNELS.map((one) => ({ value: one, label: t[`c_${one}`] })))}
      </>}
      {pick(t.buyers, t.allBuyers, kind, setKind, kinds)}
      {owner ? <>
        <Field label={c.trial}>{props => <Input {...props} type="number" min={0} max={24} value={trial} onChange={e => setTrial(e.target.value)} />}</Field>
        {+trial > 0 ? <p className="py-quiet">{c.trialNote}</p> : null}
        <fieldset><legend>{c.owners}</legend>
          {owners.map((one,i) => <div className="py-pair py-source" key={i}>
            <Field label={c.source}>{props => <Input {...props} value={one.source} onChange={e => update(i,{ source:e.target.value })} />}</Field>
            <SearchSelect label={c.partner} value={one.who || undefined} placeholder={c.first} options={options} onValueChange={who => update(i,{ who:who ?? '' })} />
            <Button variant="ghost" size="sm" onClick={() => setOwners(owners.filter((_,n) => n !== i))}>{c.remove}</Button>
          </div>)}
          <Button variant="outline" size="sm" onClick={() => setOwners([...owners,{ source:'',who:'' }])}>{c.add}</Button>
          {owners.length ? <>
            <label><input type="checkbox" checked={paid} onChange={e => setPaid(e.target.checked)} /> {c.paid}</label>
            <div className="py-pair">
              <Field label={c.sales}>{props => <Input {...props} type="number" min={0} max={100} value={sales} onChange={e => setSales(e.target.value)} />}</Field>
              <span>{c.partner} · {100 - +sales}%</span>
            </div>
          </> : null}
        </fieldset>
      </> : null}
      <fieldset><legend>{t.step}</legend><div className="py-pair"><MoneyBox label={t.stepFrom} value={over} onValueChange={setOver} currency={currency} /><Field label={t.stepGives}>{(props) => <Input {...props} inputMode="decimal" value={more} onChange={(event) => setMore(event.target.value)} />}</Field></div></fieldset>
      <ActionFoot stick note={!valid ? c.invalid : ready || from < shut ? undefined : t.wantPercent}><Button disabled={!ready} onClick={keep}>{t.keep}</Button></ActionFoot>
    </div>
  )
}
