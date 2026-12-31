// origin: workspace Home. Stable named sections keep their own rendering. Only their order is personal.
import { Fragment, Suspense, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight } from 'lucide-react'
import { Button, Select, useToast } from '@siso-blocks/bos/ui'
import { late } from '../base/late.ts'
import { useRoom } from '../home-board/index.ts'
import { useHas } from '../modules.tsx'
import { useClosed } from '../roles/sees.ts'
import { pinKey, place } from './choices.ts'
import { Order, type Board, type Pieces } from './order.tsx'
import { usePersonal } from './use-personal.ts'
import { title, useWords } from './words.ts'
import './personal.css'

export { usePersonal }

const Orders = late(() => import('../orders/index.ts').then(({ List }) => ({ default: List })))
/** What they changed, one by one, and for an owner what everybody starts from. */
function Preferences({ pieces }: { pieces: Pieces }) {
  const t = useWords(), { active, me, roles, reset, publish, defaults } = usePersonal()
  const [role, setRole] = useState(''), { toast } = useToast()
  const keys = Object.keys(me.personal ?? {})
  function name(key: string) {
    if (key === 'app.mode') return t.mode
    if (key === 'app.spacing') return t.spacing
    const [, slot, id] = key.split('.'), screen = key.endsWith('.phone') ? t.phone : t.desk
    if (key.startsWith('menu.')) return `${t.menu} · ${screen}`
    if (slot === 'order') return `${t.arrange} · ${screen}`
    if (slot === 'board') return `${t.cards} · ${screen}`
    if (key.startsWith('orders.')) return `${t.orders} · ${screen}`
    const rule = id && defaults[pinKey(id)]?.value
    return [pieces[`pin-${id}`]?.name ?? (rule ? title(t, rule) : t.orders), slot === 'view' ? screen : t.pin].join(' · ')
  }
  return <>
    {keys.length ? <><b>{t.personal}</b>{keys.map((key) => <div className="ws-personal-tools" key={key}>
      <span>{name(key)}</span><Button variant="ghost" onClick={() => key.startsWith('home.pin.') ? reset(key, ...keys.filter((k) => k.startsWith(`home.view.${key.slice(9)}.`))) : reset(key)}>{t.reset}</Button>
    </div>)}<Button variant="outline" onClick={() => reset()}>{t.resetAll}</Button></> : null}
    {me.access === 'owner' && (Object.keys(active).length || Object.keys(defaults).length) ? <>
      <label>{t.defaults}<Select value={role} onChange={(e) => setRole(e.target.value)}><option value="">{t.everyone}</option>{roles.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></label>
      <small>{t.private}</small>
      <Button onClick={() => { publish(role); toast({ type: 'success', title: t.shared }) }}>{t.apply} {roles.find((one) => one.id === role)?.name ?? t.everyone}</Button>
    </> : null}
  </>
}

/** What a person arranges besides the cards, in the panel of Customize: folded, for it is asked for seldom, and not there when it is empty. */
function Besides({ ids, pieces }: Board) {
  const t = useWords(), { active, me, defaults } = usePersonal(), sorts = ids.length > 1
  if (!sorts && !Object.keys(me.personal ?? {}).length && !(me.access === 'owner' && (Object.keys(active).length || Object.keys(defaults).length))) return null
  return <details className="ws-personal-fold">
    <summary><ChevronRight aria-hidden="true" />{t.besides}</summary>
    <div className="ws-personal-form">{sorts ? <Order ids={ids} pieces={pieces} /> : null}<Preferences pieces={pieces} /></div>
  </details>
}

/** `sheet`: every section lies in one sheet of this class under the opening, as on a phone, and the day comes before the pages. */
export function PersonalHome({ hero, sheet, needs, pages, day }: { hero?: (notice: ReactNode) => ReactNode; sheet?: string; needs: ReactNode; pages?: ReactNode; day?: ReactNode }) {
  const { active, pins, screen, safe, failed } = usePersonal(), t = useWords(), room = useRoom(), has = useHas()
  const closed = useClosed(['order']), noMoney = useClosed(['bill', 'payment'], true)
  const pieces: Pieces = {}
  if (needs) pieces.needs = { name: t.needs, content: needs }
  for (const pin of pins) {
    const { rule } = pin, blocked = !has('orders') || closed || (noMoney && (rule.show === 'owe' || rule.heap === 'owe' || rule.heap === 'spare'))
    pieces[`pin-${pin.id}`] = blocked ? { name: t.orders, content: <small>{t.blocked}</small> }
      : { name: title(t, rule), content: <Suspense fallback={null}><Orders pin={pin} /></Suspense> }
  }
  const dayPiece = day ? { day: { name: t.day, content: day } } : {}, pagePiece = pages ? { pages: { name: t.pages, content: pages } } : {}
  Object.assign(pieces, sheet ? { ...dayPiece, ...pagePiece } : { ...pagePiece, ...dayPiece })
  const ids = place(Object.keys(pieces), active[`home.order.${screen}`]?.value)
  const notice = safe || failed.length ? <small role="status">{safe ? t.safe : t.fallback}</small> : null
  const body = ids.map((id, index) => {
    const one = pieces[id]!.content, mine = id.startsWith('pin-') || (hero && id === 'needs')
    if (!index && hero && !sheet && mine) return <div className="ws-home-first" key={id}>{one}</div>
    return mine ? <section className="ws-personal-piece" key={id}>{one}</section> : <Fragment key={id}>{one}</Fragment>
  })
  return <>
    {hero ? hero(notice) : notice}
    {room && !safe ? createPortal(<Besides ids={ids} pieces={pieces} />, room) : null}
    {sheet ? <div className={sheet}>{body}</div> : body}
  </>
}
