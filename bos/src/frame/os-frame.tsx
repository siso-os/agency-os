// uihub: siso:os-frame (shadcn:sidebar, arc:command-palette, siso:bottom-tab-bar)
// The frame every Agency OS opens in: a side nav that says where you are, one search over the whole business (⌘K), the
// bell, the person at the foot, and on a phone a tab bar with the first places. Its name opens a switcher when there is
// more than one view of the business. Each person sets it their way (./prefs.ts): drag the nav's edge, pin a place, fold a
// group. It knows no router and no data: a host passes places as links, answers the search, and draws its page inside.
// The palette and type come from a look (./looks.ts), so two industries on one frame do not look alike.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useFollowing, useListen } from '../hooks/page.ts'
import { Check, ChevronRight, ChevronsUpDown, CircleHelp, Menu, Search } from 'lucide-react'
import {
  BottomTabBar, CommandPalette, Dialog, DialogContent, DialogTitle, Drawer, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Sidebar, SidebarContent, SidebarFooter,
  SidebarHeader, SidebarInset, SidebarProvider, SidebarTrigger, useLocale, useSidebar, type CommandItem,
} from '@siso-blocks/ui'
import { Face } from '../art/face.tsx'
import { AccountMenu, type AccountMenuProps } from '../loved/account-menu.tsx'
import { initials } from '../core/frame.tsx'
import type { Shut, Side } from './looks.ts'
import { Edge, Group, Peek, type OsPlace, type OsPlaceGroup } from './os-side.tsx'
import { SIDE_BASE, useFramePrefs } from './prefs.ts'
import { useFound } from './use-found.ts'
import './frame.css'

export type { OsPlace, OsPlaceGroup }
/** One way into the business: another branch, another company, or the same one as another role sees it. */
export interface OsView { id: string; name: string; line?: string; mark?: ReactNode }
export interface OsFrameProps {
  brand: { name: string; line?: string; href: string; mark?: ReactNode }
  groups: OsPlaceGroup[]
  /** The id of the open place. */
  current: string | null
  /** Where the page sits; the last one is the page itself. */
  crumbs: { label: string; href?: string }[]
  person: { name: string; role?: string; hint?: string; photo?: string }
  /** Where their name leads, when there is no `account` menu. */
  onPerson?: () => void
  /** The menu behind their name: their page, how the screen looks, another account, the way out (AccountMenu). */
  account?: Omit<AccountMenuProps, 'person' | 'face' | 'side' | 'align' | 'onPicked'>
  /** Ids of up to four places on the phone's tab bar; the rest open from its last tab. */
  tabs: string[]
  /** Answers the search. Called with '' when it opens. Leave it out and there is no search. */
  search?: (query: string) => Promise<CommandItem[]>
  onFound?: (item: CommandItem) => void
  /** At the right of the page's header: the bell, a status. */
  tools?: ReactNode
  /** Two or more turn the name at the top into a switcher. */
  views?: { title: string; items: OsView[]; current: string; onPick: (id: string) => void }
  /** What this page is for, opened from a "?" beside the tools, so the page itself carries no explanations. */
  help?: { title: string; body: ReactNode }
  /** Above the person at the foot of the nav: a level, a quiet notice. Gone when the nav is shut to icons. */
  foot?: ReactNode
  /** The nav's ground: the page's own grey, or the look's colour taken deep. The person's own choice wins. */
  side?: Side
  /** Shut, the nav keeps its icons ('icons'), or goes away and comes back when the pointer meets the edge ('away'). The person's own choice wins. */
  shut?: Shut
  /** Names this business in the browser's store, for each person's width, pins and folds. */
  store?: string
  children: ReactNode
}

const WORDS = {
  en: { search: 'Search', hint: 'Search or jump to', none: 'Nothing found', more: 'More', nav: 'Places', where: 'Where you are', toggle: 'Show or hide the side bar', person: 'Your account', pin: 'Pin', unpin: 'Unpin', pinned: 'Pinned', width: 'Side bar width', help: 'About this page', close: 'Close', switch: 'Switch view' },
  vi: { search: 'Tìm kiếm', hint: 'Tìm hoặc mở nhanh', none: 'Không tìm thấy', more: 'Thêm', nav: 'Các mục', where: 'Bạn đang ở', toggle: 'Ẩn hoặc hiện thanh bên', person: 'Tài khoản của bạn', pin: 'Ghim', unpin: 'Bỏ ghim', pinned: 'Đã ghim', width: 'Độ rộng thanh bên', help: 'Về trang này', close: 'Đóng', switch: 'Đổi góc nhìn' },
}

function Tabs({ places, current, more }: { places: OsPlace[]; current: string | null; more: string }) {
  const { setOpenMobile } = useSidebar()
  return <BottomTabBar aria-label={more} data-phone-tabs="" tabs={[
    ...places.map((place) => ({ id: place.id, label: place.short ?? place.label, icon: place.icon, render: <a href={place.href} data-tab={place.id} />, active: place.id === current, badge: place.tone === 'due' ? place.count : undefined, badgeLabel: place.countLabel })),
    { id: '_more', label: more, icon: <Menu />, render: <button type="button" data-more="" onClick={() => setOpenMobile(true)} />, active: !places.some((place) => place.id === current) },
  ]} />
}

function Finder({ open, onOpenChange, search, onFound, words }: { open: boolean; onOpenChange: (open: boolean) => void; search: NonNullable<OsFrameProps['search']>; onFound?: (item: CommandItem) => void; words: typeof WORDS.en }) {
  const [query, setQuery] = useFollowing('', open), items = useFound(open ? query : null, search)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="osf-finder">
        <DialogTitle className="sr-only">{words.search}</DialogTitle>
        {open ? <CommandPalette items={items} autoFocus label={words.search} placeholder={words.hint} emptyTitle={words.none} onQueryChange={setQuery} onClose={() => onOpenChange(false)} onSelect={(item) => { onOpenChange(false); onFound?.(item) }} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function Brand({ brand, views, words }: { brand: OsFrameProps['brand']; views: OsFrameProps['views']; words: typeof WORDS.en }) {
  const face = <><span className="osf-mark" aria-hidden="true">{brand.mark ?? initials(brand.name)}</span><span className="osf-brand-words"><b>{brand.name}</b>{brand.line ? <small>{brand.line}</small> : null}</span></>
  if (!views || views.items.length < 2) return <a className="osf-brand" href={brand.href}>{face}</a>
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="osf-brand" data-views="" aria-label={`${words.switch}: ${brand.name}${brand.line ? `, ${brand.line}` : ''}`}>{face}<ChevronsUpDown aria-hidden="true" className="osf-brand-open" /></DropdownMenuTrigger>
      <DropdownMenuContent className="osf-views" sideOffset={6}>
        <p className="osf-views-title">{views.title}</p>
        {views.items.map((view) => (
          <DropdownMenuItem key={view.id} className="osf-view" data-view={view.id} data-on={view.id === views.current || undefined} onClick={() => views.onPick(view.id)}>
            <span className="osf-view-mark" aria-hidden="true">{view.mark ?? <Face name={view.name} size={30} />}</span>
            <span className="osf-view-words"><b>{view.name}</b>{view.line ? <small>{view.line}</small> : null}</span>
            {view.id === views.current ? <Check aria-hidden="true" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Who you are, at the foot. With `account` it opens their menu; without, it goes where the host says. Either way a phone's sheet shuts. */
function Person({ person, onPerson, account, words }: Pick<OsFrameProps, 'person' | 'onPerson' | 'account'> & { words: typeof WORDS.en }) {
  const { setOpenMobile, isMobile } = useSidebar(), line = [person.hint, person.role].filter(Boolean).join(' · '), shut = () => setOpenMobile(false)
  const button = <button type="button" className="osf-person" data-person="" aria-label={`${words.person}: ${person.name}`} onClick={account ? undefined : () => { shut(); onPerson?.() }}>
    <Face name={person.name} src={person.photo} size={32} />
    <span className="osf-person-words"><b>{person.name}</b><small>{line}</small></span>
    <ChevronsUpDown aria-hidden="true" />
  </button>
  return account ? <AccountMenu {...account} person={{ name: person.name, line, photo: person.photo }} face={button} side={isMobile ? 'top' : 'inline-end'} align="end" onPicked={shut} /> : button
}

export function OsFrame({ brand, groups, current, crumbs, person, onPerson, account, tabs, search, onFound, tools, views, help, foot, side = 'soft', shut = 'icons', store = brand.name, children }: OsFrameProps) {
  const words = WORDS[useLocale() === 'vi' ? 'vi' : 'en']
  const [prefs, change] = useFramePrefs(store)
  const [finding, setFinding] = useState(false), [helping, setHelping] = useFollowing(false, current)
  const [drag, setDrag] = useState<number | null>(null)
  const width = drag ?? prefs.width ?? SIDE_BASE
  useListen('keydown', (event) => { if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey) && !event.altKey) { event.preventDefault(); setFinding((now) => !now) } }, Boolean(search))
  const all = useMemo(() => groups.flatMap((group) => group.places), [groups])
  const phone = useMemo(() => tabs.slice(0, 4).flatMap((id) => all.filter((place) => place.id === id)), [all, tabs])
  // A pinned place moves to the top and out of its group, so no row stands twice.
  const pins = (prefs.pins ?? []).filter((id) => all.some((place) => place.id === id))
  const pin = (id: string) => change({ pins: pins.includes(id) ? pins.filter((one) => one !== id) : [...pins, id] })
  const shown: OsPlaceGroup[] = [
    ...(pins.length ? [{ id: '_pins', label: words.pinned, places: pins.flatMap((id) => all.filter((place) => place.id === id)) }] : []),
    ...groups.map((group) => ({ ...group, places: group.places.filter((place) => !pins.includes(place.id)) })),
  ]
  return (
    <SidebarProvider open={prefs.open ?? true} onOpenChange={(open) => change({ open })} className="osf" data-side-ground={prefs.side ?? side} style={{ '--sidebar-width': `${width}px`, '--sidebar-width-icon': '3.25rem' } as CSSProperties}>
      <Peek away={(prefs.shut ?? shut) === 'away'} />
      <Sidebar collapsible={(prefs.shut ?? shut) === 'away' ? 'offcanvas' : 'icon'} variant="inset" className="osf-side">
        <SidebarHeader>
          <Brand brand={brand} views={views} words={words} />
          {search ? <button type="button" className="osf-search" data-search="" aria-label={words.hint} aria-keyshortcuts="Meta+K Control+K" onClick={() => setFinding(true)}><Search aria-hidden="true" /><span>{words.search}</span><kbd>⌘K</kbd></button> : null}
        </SidebarHeader>
        <SidebarContent><nav aria-label={words.nav}>{shown.map((group) => <Group key={group.id} group={group} current={current} pins={pins} onPin={pin} words={words} open={prefs.folds?.[group.id]} onOpen={(open) => change({ folds: { ...prefs.folds, [group.id]: open } })} />)}</nav></SidebarContent>
        <SidebarFooter>
          {foot ? <div className="osf-foot">{foot}</div> : null}
          <Person person={person} onPerson={onPerson} account={account} words={words} />
        </SidebarFooter>
        <Edge width={width} words={words} onWidth={(next, done) => { setDrag(done ? null : next); if (done) change({ width: next }) }} />
      </Sidebar>
      <SidebarInset className="osf-main">
        <header className="osf-head">
          <SidebarTrigger aria-label={words.toggle} className="osf-toggle" />
          <nav aria-label={words.where} className="osf-crumbs"><ol>{crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1
            return <li key={`${crumb.label}-${index}`} data-last={last || undefined}>{index ? <ChevronRight aria-hidden="true" /> : null}{!last && crumb.href ? <a href={crumb.href}>{crumb.label}</a> : <span aria-current={last ? 'page' : undefined} title={crumb.label}>{crumb.label}</span>}</li>
          })}</ol></nav>
          <div className="osf-tools">
            {search ? <button type="button" className="osf-find-phone" aria-label={words.hint} onClick={() => setFinding(true)}><Search aria-hidden="true" /></button> : null}
            {help ? <button type="button" className="osf-help" data-help="" aria-label={words.help} title={words.help} onClick={() => setHelping(true)}><CircleHelp aria-hidden="true" /></button> : null}
            {tools}
          </div>
        </header>
        <div className="osf-page">{children}</div>
      </SidebarInset>
      <Tabs places={phone} current={current} more={words.more} />
      {search ? <Finder open={finding} onOpenChange={setFinding} search={search} onFound={onFound} words={words} /> : null}
      {help ? <Drawer open={helping} onClose={() => setHelping(false)} title={help.title} closeLabel={words.close}><div className="osf-help-body">{help.body}</div></Drawer> : null}
    </SidebarProvider>
  )
}
