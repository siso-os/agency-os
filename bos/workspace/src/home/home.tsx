// origin: siso build. The first page of the day: a picture, your name, the pages you were in standing over its edge, and under
// them only what is yours: today, what waits for you, and how the work moves.
import { Fragment, Suspense, use, useMemo, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, AtSign, CalendarDays, Check, MessageCircle, Newspaper, Plus, Search, Zap } from 'lucide-react'
import { getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { GROUNDS, useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { Glyph, TONE } from '../base/glyph.tsx'
import { newsFirst, noticeUnread } from '../base/model.ts'
import { hrefOf, rowName } from '../base/links.ts'
import { Faces, Ground, groundSide } from '../base/parts.tsx'
import { nextDay } from '../base/need.ts'
import { clock, dayStart, go, keyed, to, when, words } from '../base/words.ts'
import { late } from '../base/late.ts'
import { useHourHere, usePhone } from '../base/turn.ts'
import { isBase } from '../base/bar.ts'
import { isWorld } from '../base/sky/worlds.ts'
import { useTabOn } from '../base/sky/tab.ts'
import { called } from '../base/called.ts'
import { PersonalHome, usePersonal } from '../yours/home.tsx'
import { turnDress, useDressOpen } from '../dress/index.ts'
import {
  HomeBoardToggle,
  isDefaultHomeBoardLayout,
  useArranging,
  useHomeBoard,
  useRoom,
  type HomeBoardContext,
  type HomeWidgetId,
  type HomeWidgetSpan,
} from '../home-board/index.ts'
import { Asks } from './asks.tsx'
import { First } from './first.tsx'
import { StoppedJobsBanner } from './stopped-jobs.tsx'
import { OwnerMorningCard } from '../shop-jobs/door.tsx'
import { Hello } from './hello.tsx'
import { Now } from './now.tsx'
import { Empty, Readable } from '../base/reading.tsx'
import { Quiet, together, type Bare } from './quiet.tsx'
import { hrefOn, ModulesContext, useHas, useNeeds, type Module } from '../modules.tsx'
import { comingOn } from '../wins/road.ts'
import { dueFor } from './due.ts'
import { bookedToday } from './today.ts'
import { sellsHere, useToday } from '../today/is.ts'
import { timesIn } from '../calendar/times.ts'
import { daysOn } from '../time/hours.ts'
import { DocCard } from '../docs/card.tsx'
import { FirstWeek, HowTo } from '../learn/door.tsx'
import { live, makeDoc } from '../docs/pages.ts'
import { YourPeople } from '../people/mine.tsx'
import { ShopBest, ShopMoney } from './shop.tsx'
import { foremost, TableCard } from '../tables/card.tsx'
import { Bar } from '../tables/bar.tsx'
import { dayWords, isDone, list, num, optionOf } from '../fields/api.ts'

// What stands at the head of the page comes in the page's own file (home/shop.tsx): fetched after it, its place would stand empty or the page would jump.
const CardEdge = late(() => import('../punch/edge.tsx'))
const HomeCards = late(() => import('./cards.tsx')), NewsHere = late(() => import('../briefingnews/here.tsx'))
const StepsHere = late(() => import('../wins/here.tsx')), BeginHere = late(() => import('../ready/here.tsx')), TodayHere = late(() => import('../today/today.tsx')), GoalsHere = late(() => import('../numbers/here.tsx'))
const useT = words(
  { first: 'Needs you', night: 'Still up', morning: 'Good morning', noon: 'Good afternoon', evening: 'Good evening', find: 'Find anything, or start something', today: 'Today', free: 'Nothing in the calendar today.', calendar: 'Calendar', yours: 'Coming up', all: 'My day', clear: 'Nothing else has a day yet.', moves: 'How it moves', news: 'For you', quiet: 'No news for you.', now: 'now', nowTill: 'now, until {t}', page: 'New page', done: 'Done', late: 'late', due: 'by', of: 'of', still: 'to go' },
  { first: 'Cần bạn', night: 'Khuya rồi', morning: 'Chào buổi sáng', noon: 'Chào buổi chiều', evening: 'Chào buổi tối', find: 'Tìm hoặc tạo mới', today: 'Hôm nay', free: 'Hôm nay lịch trống.', calendar: 'Lịch', yours: 'Việc sắp tới', all: 'Xem hết', clear: 'Chưa có việc nào khác có ngày.', moves: 'Tiến độ', news: 'Cho bạn', quiet: 'Chưa có tin mới.', now: 'bây giờ', nowTill: 'bây giờ, đến {t}', page: 'Trang mới', done: 'Xong', late: 'trễ', due: 'hạn', of: 'trên', still: 'còn lại' },
)
/** "Good morning, Lan", by the clock of the business and the name they are called. */
function useGreeting(): [says: string, name: string] {
  const t = useT(), me = useMe(), { lang } = useHouse(), hour = useHourHere()
  return [hour < 5 ? t.night : hour < 12 ? t.morning : hour < 18 ? t.noon : t.evening, /^(You|Bạn)$/.test(me.name.trim()) ? '' : called(me, lang)]
}
/** The usual one, or the one a block of their own brings (`home` in modules.tsx). */
export default function Home() {
  const has = useHas(), own = use(ModulesContext).find((one) => one.home && has(one.id))?.home
  return own ? <OwnHome of={own} /> : <DefaultHome />
}
function OwnHome({ of: Its }: { of: NonNullable<Module['home']> }) {
  const box = useBox(), now = useNow(60_000)
  return <Suspense fallback={null}><Its box={box} now={now} fallback={<DefaultHome />} /></Suspense>
}
/** Where things are sold, the first page is the day's: its figures, and what waits. */
const Coming = late(() => import('../mine/coming.tsx'))
const Boats = late(() => import('../boats/index.tsx'))
function DefaultHome() { return useToday() ? <TodayHere first={<PersonalHome needs={<First />} />} /> : <><Mine /><Suspense fallback={null}><Boats /></Suspense></> }
function Mine() {
  const box = useBox(), t = useT(), house = useHouse(), me = useMe(), people = usePeople(), now = useNow(60_000), [greets, name] = useGreeting(), { safe, failed, pins, active, screen } = usePersonal(), has = useHas()
  const docs = useAll('doc'), rows = useAll('row'), tables = useAll('table'), notices = useAll('notice'), goals = useAll('goal'); useAll('day')
  const lately = useMemo(() => live(docs).sort((a, z) => Number(!!z.star) - Number(!!a.star) || z.at - a.at).slice(0, 4), [docs]), needs = useNeeds(), due = useMemo(() => { const said = new Set(needs.yours.map((one) => one.href)); return dueFor(tables, rows, me.id).filter(({ row }) => !said.has(hrefOf(box, { of: 'row', id: row.id }))) }, [box, tables, rows, me.id, needs])
  const first = useMemo(() => foremost(tables, rows, 4 - lately.length), [tables, rows, lately])
  // Nothing is kept here yet: the first page asks what the business is. With its places at the side the page stands on white, and the search is beside it.
  const fresh = me.access === 'owner' && tables.length < 2 && !rows.length, plain = house.frame === 'side', sells = sellsHere(box)
  const hero = useRef<HTMLElement>(null), side = house.ground.startsWith('drawn:') ? 'dark' : groundSide(house.ground)
  useTabOn(hero, !plain && /^(ground|drawn|clay|master):/.test(house.ground) ? side : undefined)
  const today = timesIn(box, dayStart(now), daysOn(dayStart(now), 1)).filter((one) => one.people.includes(me.id) && one.says?.[me.id] !== 'no'), booked = useMemo(() => bookedToday(tables, rows, now), [tables, rows, now]), mine = notices.filter((one) => one.to === me.id && noticeUnread(one, now)).sort(newsFirst).slice(0, 5)
  const moves = tables.flatMap((table) => { const percent = table.fields.find((one) => one.type === 'percent'), state = table.fields.find((one) => one.type === 'choice'), who = table.fields.find((one) => one.type === 'person'), date = table.fields.filter((one) => one.type === 'date').at(-1); return percent ? rows.filter((row) => row.table === table.id && !row.bin && !isDone(table, row) && num(row.values[percent.id]) > 0).map((row) => ({ table, row, part: num(row.values[percent.id]), state: optionOf(state, state && row.values[state.id]), who: who ? list(row.values[who.id]) : [], due: date ? row.values[date.id] : undefined })) : [] }).sort((a, z) => z.part - a.part).slice(0, 5)
  const phone = usePhone(), horizon = phone && isBase(house)
  const scope = useMemo(() => ({ businessId: house.name || house.id, userId: me.id }), [house.name, house.id, me.id])
  const boardContext: HomeBoardContext = useMemo(() => ({ isShop: sells, hasCapability: has }), [sells, has])
  const { layout } = useHomeBoard(scope, boardContext, horizon)
  if (fresh) return <div className="ws-home ws-rise">{horizon ? <Opening /> : null}<FirstWeek /><BeginHere /><PersonalHome needs={null} /></div>
  const cards = <>
      {sells || house.front?.length ? <Suspense fallback={null}><HomeCards /></Suspense> : <div className="ws-cards ws-lately">{lately.map((one) => <DocCard key={one.id} doc={one} />)}{first.map((one) => <TableCard key={one.id} table={one} rows={rows.filter((row) => row.table === one.id && !row.bin)} />)}{has('docs') && lately.length + first.length < 4 ? <button type="button" onClick={() => go('docs', makeDoc(box).id)}><Plus aria-hidden="true" />{t.page}</button> : null}</div>}
      {has('briefingnews') ? <Suspense fallback={null}><NewsHere /></Suspense> : null}
  </>
  const coming = comingOn(box, 0, 0).length > 0
  const arranging = useArranging(), open = useDressOpen(), room = useRoom(), defaultLayout = !arranging && isDefaultHomeBoardLayout(layout, boardContext, horizon)
  const wrapSlot = (id: HomeWidgetId, span: HomeWidgetSpan, body: ReactNode) => (
    body ? <div key={id} className="ws-hb-slot" data-home-widget={id} data-home-span={span} data-wide={span === 'full' ? '' : undefined}>{body}</div> : null
  )
  const renderWidget = (id: HomeWidgetId, span: HomeWidgetSpan, inGrid: boolean): ReactNode => {
    if (id === 'needs') {
      // Default phones lead the sheet with the first request above the figures.
      const content = <Readable name={t.first}><StoppedJobsBanner /><OwnerMorningCard />{horizon && defaultLayout ? null : <First />}<Asks /></Readable>
      return inGrid ? wrapSlot(id, span, content) : content
    }
    if (id === 'cards') return inGrid ? wrapSlot(id, span, cards) : cards
    if (id === 'shop_money') {
      const content = sells ? <Readable><ShopMoney /></Readable> : null
      return inGrid && !defaultLayout ? wrapSlot(id, span, content) : content
    }
    if (id === 'steps') {
      const content = coming ? <Readable><Suspense fallback={null}><StepsHere /></Suspense></Readable> : null
      return inGrid && !defaultLayout ? wrapSlot(id, span, content) : content
    }
    if (id === 'shop_best') {
      const content = sells ? <Readable><ShopBest /></Readable> : null
      return inGrid && !defaultLayout ? wrapSlot(id, span, content) : content
    }
    if (id === 'today') {
      return <section key={id} aria-labelledby="ws-today" data-home-widget={id} data-home-span={span} data-wide={span === 'full' ? '' : undefined}><h2 id="ws-today"><CalendarDays aria-hidden="true" />{t.today}{has('calendar') ? <a href={to('calendar')}>{t.calendar}<ArrowRight aria-hidden="true" /></a> : null}</h2>
        {today.length || booked.length ? <ol className="ws-day-list">{[
          ...today.map((one) => { const on = one.start <= now && one.end > now, past = one.end <= now, body = <><b>{one.title}</b><small>{[on && (one.all || one.end >= nextDay(now) ? t.now : t.nowTill.replace('{t}', clock(one.end))), one.place].filter(Boolean).join(' · ')}</small></>; return { at: one.all ? 0 : one.start, row: <li key={one.id} data-on={on || undefined} data-past={past || undefined} style={TONE[one.tone]}><time>{one.all ? '' : clock(one.start)}</time><i />{has('calendar') ? <a href={to('calendar', one.id)}>{body}</a> : <div>{body}</div>}<Faces ids={one.people.filter((pid) => pid !== me.id)} size={24} most={3} /></li> } }),
          ...booked.map(({ table, row, at, hour, rows: of, people: on, tone, done }) => { const body = <><b>{rowName(box, row.id)}</b><small>{of.map((rid) => rowName(box, rid)).filter(Boolean).join(', ') || on.map((pid) => people.get(pid)?.name).filter(Boolean).join(', ') || table.name}</small></>; return { at: hour ? at : 0, row: <li key={row.id} data-past={done || undefined} style={TONE[tone]}><time>{hour ? clock(at) : ''}</time><i />{has('tables') ? <a href={hrefOf(box, { of: 'row', id: row.id })}>{body}</a> : <div>{body}</div>}<Faces ids={on.filter((pid) => pid !== me.id)} size={24} most={3} /></li> } }),
        ].sort((a, z) => a.at - z.at).map((one) => one.row)}</ol> : <Empty>{t.free}</Empty>}</section>
    }
    if (id === 'upcoming') {
      return <section key={id} aria-labelledby="ws-yours" data-home-widget={id} data-home-span={span} data-wide={span === 'full' ? '' : undefined}><h2 id="ws-yours"><Check aria-hidden="true" />{t.yours}{due.length ? <small>{due.length}</small> : null}{has('day') ? <a href={to('day')}>{t.all}<ArrowRight aria-hidden="true" /></a> : null}</h2>
        <Suspense fallback={null}><Coming due={due} empty={<Empty>{t.clear}</Empty>} /></Suspense></section>
    }
    if (id === 'news') {
      return <section key={id} aria-labelledby="ws-news" data-home-widget={id} data-home-span={span} data-wide={span === 'full' ? '' : undefined}><h2 id="ws-news"><AtSign aria-hidden="true" />{t.news}</h2>
        {mine.length ? <ul className="ws-for">{mine.map((one) => { const by = people.get(one.by), href = one.href || hrefOf(box, one.on), body = <>{one.via ? <i className="ws-via" aria-hidden="true">{one.on?.of === 'paper' ? <Newspaper /> : <Zap />}</i> : <Who person={by} size={34} />}<span>{one.via || one.by === me.id ? null : <b>{by?.name} </b>}{one.words}</span><time>{when(one.at)}</time></>; return <li key={one.id}>{hrefOn(box, href, me) ? <a href={href} onClick={() => box.quietly(() => box.patch('notice', one.id, { read: true, remindAt: undefined }))}>{body}</a> : <div onClick={() => box.quietly(() => box.patch('notice', one.id, { read: true, remindAt: undefined }))}>{body}</div>}</li> })}</ul> : <Empty>{t.quiet}</Empty>}</section>
    }
    if (id === 'goals') {
      const content = has('numbers') && goals.some((one) => !one.won) ? <Readable><Suspense fallback={null}><GoalsHere /></Suspense></Readable> : null
      return inGrid && !defaultLayout ? wrapSlot(id, span, content) : content
    }
    if (id === 'people') {
      const content = <Readable><YourPeople of={me} /></Readable>
      return inGrid && !defaultLayout ? wrapSlot(id, span, content) : content
    }
    if (id === 'moves') {
      return moves.length ? <section key={id} aria-labelledby="ws-moves" data-home-widget={id} data-home-span={span} data-wide={span === 'full' ? '' : undefined}><h2 id="ws-moves"><MessageCircle aria-hidden="true" />{t.moves}</h2>
        <ul className="ws-moves">{moves.map(({ row, part, state, who, due: by }) => { const body = <><b>{rowName(box, row.id)}</b><Bar value={part} tone={state?.tone === 'crit' || state?.tone === 'warn' ? state.tone : undefined} /><em>{part}%</em><span>{state ? <span className="ws-tag" data-dot="" style={TONE[state.tone]}>{state.label}</span> : null}{by ? <small>{t.due} {dayWords(by)}</small> : null}</span><Faces ids={who} size={24} most={3} /></>; return <li key={row.id}>{has('tables') ? <a href={hrefOf(box, { of: 'row', id: row.id })}>{body}</a> : <div>{body}</div>}</li> })}</ul></section> : null
    }
    return null
  }
  // One quiet mark at the end of the greeting's own row. What else a person arranges for themselves stands in the panel it opens, except when that needs saying.
  const headTools = (control: ReactNode) => (
    <span className="ws-hb-head-actions">
      {safe || failed.length ? control : room ? createPortal(control, room) : null}
      {phone ? <HowTo className="ws-hb-toggle" /> : null}
      <HomeBoardToggle open={open} onToggle={turnDress} />
    </span>
  )
  // As it comes, the head of the page is one sheet over the edge of the picture with the money in it, and the pages under it. Once somebody
  // arranged it every card lies where they laid it: only what waits still stands over that edge, when they have it first and nothing else goes before it.
  const top = layout.widgets.find((one) => !one.hidden), leads = !arranging && !horizon && top?.id === 'needs' && top.span === 'full' && !pins.length && !active[`home.order.${screen}`]
  const led: HomeWidgetId[] = defaultLayout ? (horizon ? ['cards'] : ['needs', 'shop_money', 'cards']) : leads ? ['needs'] : []
  // Parts with nothing in them that stand one after the other say so in one line; while somebody arranges, each is a card to take hold of.
  const bare = (id: string) => !arranging && ((id === 'today' && !today.length && !booked.length) || (id === 'upcoming' && !due.length) || (id === 'news' && !mine.length))
  const visible = layout.widgets
    .filter(one => !one.hidden && !led.includes(one.id))
    .map(one => ({ id: one.id, span: one.span, drawn: renderWidget(one.id, one.span, true) }))
    .filter(one => one.drawn)
  const day = (
    <div className="ws-home-in" data-home-board="">
      <FirstWeek />
      {together(visible, bare).map(group => {
        const first = group[0]!
        return group.length > 1
          ? <Quiet key={first.id} of={group.map(({ id, span }) => ({ id: id as Bare, span }))} />
          : <Fragment key={first.id}>{first.drawn}</Fragment>
      })}
    </div>
  )
  if (horizon) {
    return (
      <div className="ws-home ws-rise">
        <PersonalHome
          hero={(control) => <><Opening control={headTools(control)} /></>}
          sheet="ws-horizon-agenda"
          needs={defaultLayout ? <Readable name={t.first}><StoppedJobsBanner /><OwnerMorningCard /><First /></Readable> : null}
          day={day}
          pages={defaultLayout ? cards : undefined}
        />
      </div>
    )
  }
  const desktopNeeds = led.includes('needs') ? (
    <Readable name={t.first}>
      <StoppedJobsBanner />
      <OwnerMorningCard />
      <First />
      {defaultLayout && sells ? <Readable><ShopMoney /></Readable> : null}
      <Asks />
    </Readable>
  ) : null
  return (
    <div className="ws-home ws-rise">
      <PersonalHome
        hero={(control) => <>
          <section ref={hero} className="ws-hero" data-landscape={!plain && house.groundChosen && GROUNDS.some((one) => one.name === house.ground && one.landscape) || undefined} data-plain={plain || undefined} data-side={side}>
            {plain ? null : <Ground cover={house.ground} deep greeting={!house.groundChosen || isWorld(house.ground)} hour />}
            <div><time>{new Intl.DateTimeFormat(intlLocale(getLocale()), { weekday: 'long', day: 'numeric', month: 'long', timeZone: house.zone || undefined }).format(now)}</time><div className="ws-personal-greeting"><Hello greets={greets} name={name} />{headTools(control)}</div>
              {plain ? null : <button type="button" className="ws-hero-find" onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))}><Search aria-hidden="true" /><span>{t.find}</span><kbd aria-hidden="true">{keyed('K')}</kbd></button>}<Now /></div>
            <Suspense fallback={null}><CardEdge /></Suspense>
          </section>
          
        </>}
        needs={desktopNeeds}
        pages={defaultLayout ? cards : undefined}
        day={day}
      />
    </div>
  )
}

function Opening({ control }: { control?: ReactNode }) {
  const house = useHouse(), [greets, name] = useGreeting()
  return <section className="ws-horizon-opening ws-first-greeting" data-verify="greeting">
    <Ground cover={house.ground} deep greeting={!house.groundChosen || isWorld(house.ground)} hour />
    <Suspense fallback={null}><CardEdge /></Suspense>
    <div>
      <div className="ws-personal-greeting"><Hello greets={greets} name={name} warm />{control}</div>
    </div>
  </section>
}
