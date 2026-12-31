// origin: siso build. Where an owner turns the photos of a place on and says how long a yes and a link are good, with the orders that wait for one under it.
import { useState, type FormEvent } from 'react'
import { Camera } from 'lucide-react'
import { Button, Field, Input } from '@siso-blocks/bos/ui'
import { Switch } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { Two } from '../base/list.tsx'
import { fill } from '../base/money-say.ts'
import { to } from '../base/words.ts'
import { DEFAULT_APPROVAL_DAYS, DEFAULT_LINK_DAYS } from './site-check.ts'
import { useSiteT } from './site-say.ts'
import { dayOf, useSend, useSites, type SiteLine } from './site-use.ts'

/** As the server reads them when nothing is said. */
const LIMIT = 60, MOST = { approvalDays: 365, linkDays: 90, limitPerHour: 1000 } as const
type Name = keyof typeof MOST
export function SiteRules() {
  const t = useSiteT(), { lines, held } = useSites(), { siteCheck } = useHouse()
  return (
    <div className="ws-dlv-ask">
      <SetSite key={JSON.stringify(siteCheck ?? {})} held={held} />
      {siteCheck?.on || lines.length ? <section aria-label={t.list}><h3 className="ws-dlv-h">{t.list}</h3>{lines.length ? <ul className="ws-dlv-files">{lines.map((one) => <Order key={one.check.id} one={one} />)}</ul> : <p className="ws-dlv-soft">{t.none}</p>}</section> : null}
    </div>
  )
}
function Order({ one: { check, order, state, missing } }: { one: SiteLine }) {
  const t = useSiteT(), says = { ask: '', photos: fill(t.needs, { n: missing }), look: t.look, back: t.sentBackWaits, good: check.approved ? fill(t.approved, { d: dayOf(check.approved.until) }) : '', over: t.look }[state]
  return <li><a href={to('orders', order.id)}><Two mark={<Camera />} top={order.who} under={fill(t.order, { n: order.number })} /><span className="ws-dlv-end"><small className={state === 'look' || state === 'over' ? 'text-warn' : undefined}>{says}</small></span></a></li>
}
function SetSite({ held }: { held: number }) {
  const box = useBox(), t = useSiteT(), { siteCheck: had } = useHouse(), may = isOwner(box.one('person', box.me)), step = useSend(), [on, setOn] = useState(!!had?.on), [seen, setSeen] = useState(false)
  const [typed, setTyped] = useState<Record<Name, string>>({ approvalDays: String(had?.approvalDays ?? DEFAULT_APPROVAL_DAYS), linkDays: String(had?.linkDays ?? DEFAULT_LINK_DAYS), limitPerHour: String(had?.limitPerHour ?? LIMIT) })
  const read = (name: Name) => { const n = Number(typed[name]); return /^\d+$/.test(typed[name].trim()) && n >= 1 && n <= MOST[name] ? n : undefined }, now = { approvalDays: read('approvalDays'), linkDays: read('linkDays'), limitPerHour: read('limitPerHour') }
  const save = (event: FormEvent) => {
    event.preventDefault(); setSeen(true)
    const { approvalDays, linkDays, limitPerHour } = now
    if (!may || !approvalDays || !linkDays || !limitPerHour) return
    const next = { ...had, on, approvalDays, linkDays, limitPerHour }
    void step.send(() => { box.patch('house', 'house', { siteCheck: next }) }, () => { const is = box.one('house', 'house')?.siteCheck; return is?.on === on && is.approvalDays === approvalDays && is.linkDays === linkDays && is.limitPerHour === limitPerHour }, t.saved)
  }
  const box_ = (name: Name, label: string, help?: string) => <Field label={label} help={help} error={seen && now[name] === undefined ? fill(t.bad, { a: 1, z: MOST[name] }) : undefined}>{(props) => <Input {...props} inputMode="numeric" value={typed[name]} disabled={!may} onChange={(event) => { setTyped((all) => ({ ...all, [name]: event.target.value })); step.clear() }} />}</Field>
  return (
    <form className="ws-dlv-form" onSubmit={save} noValidate>
      <p className="ws-dlv-soft">{t.why}</p>
      <label className="ws-dlv-turn"><span><b>{t.on}</b><small>{t.onWhy}</small></span><Switch checked={on} disabled={!may} onCheckedChange={(to) => { setOn(to); step.clear() }} label={t.on} /></label>
      {had?.on && !on && held ? <p className="ws-dlv-soft text-warn" role="status">{fill(t.offFrees, { n: held })}</p> : null}
      {on ? <><div className="ws-dlv-pair">{box_('approvalDays', t.approvalDays, t.approvalHelp)}{box_('linkDays', t.linkDays)}</div>{box_('limitPerHour', t.limit, t.limitHelp)}</> : null}
      {step.stop ? <p className="ws-dlv-soft text-crit" role="alert">{step.stop}</p> : null}
      {may ? <div className="ws-dlv-two"><Button type="submit" disabled={step.busy}>{step.busy ? t.saving : t.save}</Button></div> : <p className="ws-dlv-soft">{t.ownerOnly}</p>}
    </form>
  )
}
