// origin: a partner's screen, set again from our own side nav. The frame of a business that sells: the places stand in a bar at the side, the
// page's name and buttons in a bar on top, and on a phone the first places are at the thumb. It takes what the other frame takes.
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, ChevronsUpDown, CircleHelp, MessageSquareWarning, Search } from 'lucide-react'
import { AccountMenu, Edge, Face, SIDE_BASE, initials, useFramePrefs, useMedia, useTypingBelow, type AccountMenuProps, type NotchFrameProps, type NotchPlace } from '@siso-blocks/bos'
import { PageBarProvider } from '@siso-blocks/bos/desk'
import { AskSign, BottomTabBar, Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar, type BottomTab } from '@siso-blocks/bos/ui'
import { TurnIcon } from '../base/art.tsx'
import { BarContext } from '../base/bar.ts'
import { keyed, to, words } from '../base/words.ts'
import { phoneTabsFor } from './job-menu.ts'
import { sideGroups } from './rows.ts'
import { putAway } from './your-menu.ts'
import { closeLearn, LearnDrawer, openLearn, useLearnHost, useLearnNotesHost, useLearnState } from '../learn/door.tsx'
import './side.css'

const useT = words(
  { find: 'Search…', more: 'show what is under it', less: 'hide what is under it', all: 'More', nav: 'Places', fold: 'Show or hide the side bar', you: 'You', help: 'How to do this', wrong: 'Feedback', ask: 'Ask', settings: 'Settings', phone: 'On your phone', pin: 'Pin', unpin: 'Unpin', pinned: 'Pinned', width: 'Side bar width', waits: 'waiting' },
  { find: 'Tìm…', more: 'hiện các mục bên trong', less: 'ẩn các mục bên trong', all: 'Thêm', nav: 'Các mục', fold: 'Ẩn hoặc hiện thanh bên', you: 'Bạn', help: 'Cách làm việc này', wrong: 'Góp ý', ask: 'Hỏi', settings: 'Cài đặt', phone: 'Trên điện thoại', pin: 'Ghim', unpin: 'Bỏ ghim', pinned: 'Đã ghim', width: 'Độ rộng thanh bên', waits: 'đang chờ' },
)
/** As wide as the names in it need. */
const WIDE = 232

export interface SideFrameProps extends Pick<NotchFrameProps, 'brand' | 'places' | 'current' | 'phone' | 'foot' | 'end' | 'children'> {
  account: Omit<AccountMenuProps, 'face' | 'side' | 'align' | 'onPicked'>
  onFind: () => void; onWrong: () => void
  /** The bar stands on the business's own colour taken deep, and the page lies on it as a sheet. */
  deep?: boolean
  /** What is open brings a frame of its own: this one is away. */
  alone?: boolean
  /** The helper beside the page. */
  ask: { reply?: string; open: boolean; onToggle: () => void }
  /** So many of the places are what this person's job opens every day, and the others stand under More; none: each lies under the first of its part. */
  daily?: number
}
const TABLET = '(min-width: 768px) and (max-width: 1099.98px)'
export default function SideFrame(props: SideFrameProps) {
  const t = useT(), [prefs, change] = useFramePrefs(`ws-${props.brand.name}`), [drag, setDrag] = useState<number | null>(null), width = drag ?? prefs.width ?? WIDE
  // On a tablet the page needs the room: the places stand as icons, and open until the app is opened again.
  const tablet = useMedia(TABLET), [shown, setShown] = useState(false)
  return (
    <SidebarProvider open={tablet ? shown : prefs.open ?? true} onOpenChange={(open) => (tablet ? setShown(open) : change({ open }))} className="ws ws-side" data-side={props.deep && !props.alone ? 'deep' : undefined} style={{ '--sidebar-width': `${width}px`, '--sidebar-width-icon': '3.25rem' } as CSSProperties}>
      {props.alone ? null : <Sidebar collapsible="icon" className="ws-side-bar">
        <Places {...props} folds={prefs.folds ?? {}} onFold={(id, open) => change({ folds: { ...prefs.folds, [id]: open } })} />
        <Edge width={width} words={t} onWidth={(next, done) => { setDrag(done ? null : next); if (done) change({ width: next === SIDE_BASE ? WIDE : next }) }} />
      </Sidebar>}
      <Page {...props} />
    </SidebarProvider>
  )
}

function Place({ one, on, under = 0, fold }: { one: NotchPlace; on: boolean; /** What waits in the places folded away under it. */ under?: number; fold?: { open: boolean; turn: () => void } }) {
  const { isMobile, setOpenMobile } = useSidebar(), t = useT(), waits = (one.badge ?? 0) + under
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={on} tooltip={one.label}><a href={one.href} data-page={one.id} aria-current={on ? 'page' : undefined} onClick={() => { if (isMobile) setOpenMobile(false) }}>{one.icon}<span>{one.label}</span></a></SidebarMenuButton>
      {fold ? <button type="button" className="ws-side-fold-one" aria-expanded={fold.open} aria-label={`${one.label}: ${fold.open ? t.less : t.more}`} onClick={fold.turn}><ChevronRight aria-hidden="true" /></button> : null}
      {waits ? <SidebarMenuBadge className="ws-side-many">{waits > 99 ? '99+' : waits}<span className="sr-only"> {t.waits}</span></SidebarMenuBadge> : null}
    </SidebarMenuItem>
  )
}
/** The last row, with the rest of the places behind it. What a person put away stands at its end, and what waits in there is still said. */
function Folded({ id, name, places, away = [], current, open, onFold }: { id: string; name: string; places: NotchPlace[]; away?: NotchPlace[]; current: string | null; open?: boolean; onFold: (id: string, open: boolean) => void }) {
  const t = useT(), all = [...places, ...away], on = open || all.some((one) => one.id === current), waits = all.reduce((n, one) => n + (one.badge ?? 0), 0)
  return <>
    <SidebarMenuItem className="ws-side-more-row">
      <button type="button" className="ws-side-more-btn" aria-expanded={on} onClick={() => onFold(id, !on)}>
        <ChevronRight aria-hidden="true" />
        <span>{name}</span>
        {!on && waits ? <SidebarMenuBadge className="ws-side-many">{waits > 99 ? '99+' : waits}<span className="sr-only"> {t.waits}</span></SidebarMenuBadge> : null}
      </button>
    </SidebarMenuItem>
    {on ? <li className="ws-side-under ws-side-more-list"><ul>{places.map((one) => <Place key={one.id} one={one} on={one.id === current} />)}</ul>
      {away.length ? <><b className="ws-side-away">{putAway()}</b><ul>{away.map((one) => <Place key={one.id} one={one} on={one.id === current} />)}</ul></> : null}</li> : null}
  </>
}
/** Selling is what a shop does all day, so what lies under it is in sight until somebody folds it. */
const OPEN = new Set(['orders'])
function Places({ brand, deep, places, current, account, onFind, folds, onFold, daily }: SideFrameProps & { folds: Record<string, boolean>; onFold: (id: string, open: boolean) => void }) {
  const t = useT(), { isMobile, setOpenMobile } = useSidebar(), shut = () => setOpenMobile(false), rows = useMemo(() => sideGroups(places), [places]), there = places.filter((one) => !one.aside && !one.hidden), curated = daily ? { daily: there.slice(0, daily), more: there.slice(daily) } : null, away = places.filter((one) => one.hidden), { person } = account
  return <>
    <SidebarHeader className={deep ? 'ws-side-deep' : undefined}>
      {brand.pick ? brand.pick : <a className="ws-side-brand" href={brand.href} onClick={shut} aria-label={brand.name}>{brand.alone ? <span className="ws-side-logo">{brand.mark}</span> : <><i aria-hidden="true">{brand.mark ?? initials(brand.name)}</i><b>{brand.name}</b></>}</a>}
      <button type="button" className="ws-side-find" aria-label={t.find} aria-keyshortcuts="Meta+K Control+K" onClick={() => { shut(); onFind() }}><Search aria-hidden="true" /><span>{t.find}</span><kbd>{keyed('K')}</kbd></button>
    </SidebarHeader>
    <SidebarContent>
      <nav aria-label={t.nav}>
        {curated ? (
          <SidebarMenu>
            {curated.daily.map((one) => <Place key={one.id} one={one} on={one.id === current} />)}
            {curated.more.length || away.length ? <Folded id="_more" name={t.all} places={curated.more} away={away} current={current} open={isMobile || folds._more} onFold={onFold} /> : null}
          </SidebarMenu>
        ) : (
          <SidebarMenu>{rows.map(({ one, under }) => {
            const here = under.some((each) => each.id === current), open = here || (folds[one.id] ?? OPEN.has(one.id))
            return <Fragment key={one.id}>
              <Place one={one} on={one.id === current} under={open ? 0 : under.reduce((n, each) => n + (each.badge ?? 0), 0)} {...(under.length ? { fold: { open, turn: () => onFold(one.id, !open) } } : {})} />
              {open && under.length ? <li className="ws-side-under"><ul>{under.map((each) => <Place key={each.id} one={each} on={each.id === current} />)}</ul></li> : null}
            </Fragment>
          })}
            {away.length ? <Folded id="_away" name={putAway()} places={away} current={current} open={folds._away} onFold={onFold} /> : null}
          </SidebarMenu>
        )}
        <p className="ws-side-links"><a href={to('settings')} onClick={shut}>{t.settings}</a><a href={to('settings', 'phone')} onClick={shut}>{t.phone}</a></p>
      </nav>
    </SidebarContent>
    <SidebarFooter>
      <AccountMenu {...account} side={isMobile ? 'top' : 'inline-end'} align="end" onPicked={shut} face={<button type="button" className="ws-side-you" aria-label={`${t.you}: ${person.name}`}><Face name={person.name} src={person.photo} size={32} /><span><b>{person.name}</b>{person.line ? <small>{person.line}</small> : null}</span><ChevronsUpDown aria-hidden="true" /></button>} />
    </SidebarFooter>
  </>
}

function Page({ places, current, phone, foot, end, ask, onWrong, onFind, alone, children }: SideFrameProps) {
  const t = useT(), { isMobile, openMobile, setOpenMobile } = useSidebar(), typing = useTypingBelow(), here = places.find((one) => one.id === current)
  const learn = useLearnState(), hosted = useLearnHost(), notes = useLearnNotesHost()
  const prev = useRef(current)
  useEffect(() => {
    if (prev.current !== current) {
      if (prev.current !== 'training') closeLearn()
      prev.current = current
    }
  }, [current])
  const [name, setName] = useState<HTMLElement | null>(null), [does, setDoes] = useState<HTMLElement | null>(null)
  const goesBack = isMobile && !!phone?.back, bar = useMemo(() => ({ name, does, low: isMobile, back: goesBack }), [name, does, isMobile, goesBack]), desk = useMemo(() => ({ title: name, actions: does, notes }), [name, does, notes])
  const row = phone?.first ? phone.first.slice(0, 3).flatMap((id) => places.filter((one) => one.id === id)) : phoneTabsFor(places).tabs, moreBadge = places.reduce((n, one) => n + (one.aside || row.includes(one) ? 0 : one.badge ?? 0), 0)
  const tab = (one: NotchPlace): BottomTab => ({ id: one.id, label: one.label, short: one.short, icon: one.icon, badge: one.badge, badgeLabel: t.waits, active: one.id === current, render: <a href={one.href} onClick={() => { if (one.id === current) phone?.onAgain?.() }} /> })
  return (
    <div className="ws-side-in">
      {alone ? null : <header className="ws-side-top">
        {isMobile ? phone?.back ? <button type="button" className="ws-side-back" aria-label={phone.back.label} onClick={phone.back.onBack}><ChevronLeft aria-hidden="true" /></button> : null : <SidebarTrigger aria-label={t.fold} className="ws-side-fold" />}
        <div className="ws-side-where"><div className="ws-side-name" ref={setName} /><span className="ws-side-called">{here?.label}</span></div>
        <div className="ws-side-does" ref={setDoes} />
        <div className="ws-side-end">
          {isMobile ? <>
            <button type="button" className="ws-side-do" aria-label={t.help} aria-expanded={learn.open} onClick={() => openLearn('page')}><CircleHelp aria-hidden="true" /></button>
            <button type="button" className="ws-side-do" aria-label={t.find} onClick={onFind}><Search aria-hidden="true" /></button>
          </> : <>
            <button type="button" className="ws-side-do" title={t.help} aria-expanded={learn.open} onClick={() => openLearn('page')}><CircleHelp aria-hidden="true" /><span>{t.help}</span></button>
            <button type="button" className="ws-side-do" title={t.wrong} onClick={onWrong}><MessageSquareWarning aria-hidden="true" /><span>{t.wrong}</span></button>
            <button type="button" className="ws-ask" title={t.ask} aria-expanded={ask.open} onClick={ask.onToggle}><AskSign full reply={ask.reply} /><span>{t.ask}</span></button></>}
          {end}
        </div>
      </header>}
      <div role={alone ? undefined : 'main'} className="ws-side-page bos-notch-page"><BarContext value={bar}><PageBarProvider value={desk}>{children}</PageBarProvider></BarContext></div>
      {hosted ? null : <LearnDrawer pageId={current ?? 'home'} pageLabel={here?.label} />}
      {foot ? <div className="ws-side-foot">{foot}</div> : null}
      {isMobile && !phone?.whole && !typing ? <BottomTabBar placement="inline" aria-label={t.nav} tabs={[...row.map(tab),
        { id: '_ask', detached: true, label: t.ask, icon: <AskSign reply={ask.reply} />, active: ask.open, render: <button type="button" aria-pressed={ask.open} onClick={ask.onToggle} /> },
        { id: '_more', label: t.all, icon: <TurnIcon from="menu" to="close" on={openMobile} size={20} />, badge: moreBadge || undefined, badgeLabel: t.waits, active: !ask.open && !row.some((one) => one.id === current), render: <button type="button" aria-expanded={openMobile} onClick={() => setOpenMobile(!openMobile)} /> }]} /> : null}
    </div>
  )
}
