// origin: siso build. The side customers see, from inside: every page that can be open, as it looks this moment, whether it is, and what
// came in through it.
import { useRef } from 'react'
import { ArrowRight, Columns3, Plus } from 'lucide-react'
import { Face, useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { hrefOf, rowName } from '../base/links.ts'
import type { Site } from '../base/model.ts'
import { go, to, when, words } from '../base/words.ts'
import { hrefOn, useHas } from '../modules.tsx'
import { Bar } from '../base/page-bar.tsx'
import { Both } from './both.tsx'
import { front } from './draw.ts'
import { Front } from './front.tsx'
import { FormSite } from './form.tsx'
import { Mine } from './mine.tsx'
import { OfferPage, Offers } from './offers.tsx'
import { choose, form as drawForm, list, mine as drawMine } from './pages.ts'
import { canOpen } from './asks.ts'
import { cameOf, change, draftOf, formsOf, siteFor, week } from './sites.ts'
import { offered } from '../booking/free.ts'
import { Tell } from '../booking/tell.tsx'
import { useReturn } from '../doors/use-window.ts'
import { OnOff, Ways } from './ways.tsx'
import { When } from './when.tsx'
import { Small, Window } from './window.tsx'
import './outside.css'

const useT = words(
  { title: 'Outside', more: 'More', open: 'Open to everybody', hidden: 'Shut. Only you see it.', front: 'Front page', book: 'Booking', mine: 'Their own page', both: 'Both sides', shut: 'Shut', week: 'this week', came: 'Came in', edit: 'Change it', newForm: 'New form', visit: 'booked', row: 'filled in', thread: 'wrote', none: 'Nobody yet' },
  { title: 'Trang khách', more: 'Thêm', open: 'Ai cũng xem được', hidden: 'Đang đóng. Chỉ bạn thấy.', front: 'Trang chính', book: 'Đặt lịch', mine: 'Trang riêng của khách', both: 'Xem cả hai phía', shut: 'Đang đóng', week: 'tuần này', came: 'Vừa vào', edit: 'Chỉnh sửa', newForm: 'Biểu mẫu mới', visit: 'đã đặt', row: 'đã điền', thread: 'đã nhắn', none: 'Chưa có ai' },
)
export default function Outside({ path: [at, id, ...rest] }: { path: string[] }) {
  if (at === 'see' && id) return <See to={[id, ...rest].join('/')} />
  if (at === 'front') return <Front />
  if (at === 'book') return id ? <OfferPage key={id} id={id} /> : <Offers />
  if (at === 'mine') return <Mine id={id} />
  if (at === 'form' && id) return <FormSite key={id} id={id} />
  if (at === 'both') return <Both />
  if (at === 'when') return <When />
  if (at === 'tell') return <Tell />
  return <All />
}
/** Without a server the address leads here: the page and nothing around it. What is pressed in it is one step back in the browser. */
function See({ to: where }: { to: string }) { const { to: here, n, went } = useReturn(where); return <div className="ws-out-see"><Window key={n} to={here} onWent={went} /></div> }

export function Bars({ days, label }: { days: number[]; label: string }) { const most = Math.max(1, ...days), all = days.reduce((sum, one) => sum + one, 0); return <span className="ws-out-bars" role="img" aria-label={`${all} ${label}`}><b>{all}</b><i aria-hidden="true">{days.map((one, n) => <u key={n} style={{ blockSize: `${Math.max(8, (one / most) * 100)}%` }} data-none={!one || undefined} />)}</i></span> }

function All() {
  const t = useT(), box = useBox(), house = useHouse(), now = useNow(60_000), held = useRef(new Map<string, Site>())
  useAll('offer'); useAll('visit'); const sites = useAll('site'), threads = useAll('thread'); useAll('table'); useAll('row')
  const main = siteFor(box, 'front', held.current), book = siteFor(box, 'book', held.current), mine = siteFor(box, 'mine', held.current), first = offered(box)[0], customer = threads.filter(canOpen).sort((a, z) => Number(!!z.page?.on) - Number(!!a.page?.on) || z.at - a.at)[0], forms = formsOf(box), came = sites.flatMap(cameOf).sort((a, z) => z.at - a.at).slice(0, 8)
  const nameFor = (what: string, of: string) => (what === 'visit' ? box.one('visit', of)?.name : what === 'row' ? rowName(box, of) : box.one('thread', of)?.who.name) || ''
  return (
    <div className="ws-sheet ws-out">
      <Bar title={t.title} say={t.more} act={{ icon: <Plus aria-hidden="true" />, label: t.newForm, run: () => go('tables') }} />
      <section className="ws-out-main" data-on={main.on}>
        <a className="ws-out-desk" href={to('outside', 'front')} aria-label={`${t.edit}: ${t.front}`}><Small wide={1440} tall={810} to={main.key} draw={(on) => front(on, main)} /></a>
        <a className="ws-out-hand" href={to('outside', 'front')} tabIndex={-1} aria-hidden="true"><Small wide={390} tall={740} to={main.key} draw={(on) => front(on, main)} /></a>
        <div className="ws-out-say">
          <div className="ws-out-open"><h1>{main.title || house.name}</h1><OnOff name={t.front} on={main.on} onChange={(on) => change(box, main, { on })} /></div>
          <p>{main.on ? t.open : t.hidden}</p>
          <div className="ws-out-row"><a className="ws-quiet" href={to('outside', 'front')}>{t.edit}<ArrowRight aria-hidden="true" /></a><a className="ws-quiet" href={to('outside', 'both')}><Columns3 aria-hidden="true" />{t.both}</a>{main.on ? <Ways to={main.key} name={house.name} /> : null}</div>
          {sites.some((one) => one.on && one.kind !== 'shop') ? <div className="ws-out-week"><Bars days={week(box, sites, now)} label={t.week} /><small>{t.week}</small></div> : null}
        </div>
      </section>
      <ul className="ws-out-pages">
        <li data-on={book.on}><a className="ws-out-phone" href={to('outside', 'book')} aria-label={`${t.edit}: ${t.book}`}><Small wide={390} tall={600} to={book.key} draw={(on) => (first ? choose(on, book, first, `${book.key}/${first.id}`, {}) : list(on, book))} /></a><Card site={book} name={t.book} href={to('outside', 'book')} /></li>
        <li data-on={mine.on}><a className="ws-out-phone" href={to('outside', 'mine')} aria-label={`${t.edit}: ${t.mine}`}><Small wide={390} tall={600} to={customer?.page?.key ?? 'x'} draw={(on) => (customer ? drawMine(on, customer, 'x') : front(on, main))} /></a><Card site={mine} name={t.mine} href={to('outside', 'mine')} bare /></li>
        {forms.map(({ table, view, site }) => { const own = site ?? held.current.get(`${table.id}/${view.id}`) ?? held.current.set(`${table.id}/${view.id}`, draftOf(box, 'form', { table: table.id, view: view.id, id: `form-${table.id}-${view.id}` })).get(`${table.id}/${view.id}`)!; return <li key={`${table.id}/${view.id}`} data-on={own.on}><a className="ws-out-phone" href={to('outside', 'form', own.id)} aria-label={`${t.edit}: ${view.name}`}><Small wide={390} tall={600} to={own.key} draw={(on) => drawForm(on, { ...own, whole: true })} /></a><Card site={own} name={own.title || view.name} href={to('outside', 'form', own.id)} /></li> })}
      </ul>
      {came.length ? <section className="ws-out-came"><h2>{t.came}</h2><ul>{came.map((one) => { const visit = one.what === 'visit' ? box.one('visit', one.of) : undefined, thread = one.what === 'thread' ? box.one('thread', one.of) : visit ? box.one('thread', visit.thread) : undefined, name = nameFor(one.what, one.of), href = visit ? to('inbox', visit.thread) : hrefOf(box, { of: one.what === 'row' ? 'row' : 'thread', id: one.of }), body = <><Face name={name} src={thread?.who.photo} size={40} /><b>{name}</b><span>{visit ? box.one('offer', visit.offer)?.name : t[one.what]}</span><time>{when(one.at)}</time></>; return <li key={one.id}>{hrefOn(box, href) ? <a href={href}>{body}</a> : <div>{body}</div>}</li> })}</ul></section> : null}
    </div>
  )
}
function Card({ site, name, href, bare }: { site: Site; name: string; href: string; bare?: boolean }) {
  const t = useT(), box = useBox()
  return (
    <div className="ws-out-card">
      <div className="ws-out-card-head">
        <a className="ws-reach" href={href}><b>{name}</b></a>
        <OnOff name={name} on={site.on} onChange={(on) => change(box, site, { on })} />
      </div>
      <div className="ws-out-card-stat">
        {site.on ? (bare ? <small>{t.open}</small> : <Bars days={week(box, [site])} label={t.week} />) : <small>{t.shut}</small>}
      </div>
      <div className="ws-out-card-acts">
        {site.on && !bare ? <Ways to={site.key} name={name} /> : null}
      </div>
    </div>
  )
}
