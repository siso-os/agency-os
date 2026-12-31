// uihub: siso:bos-notch-frame
// A page in a dark frame. What is the same on every page stands in the frame: whose it is, where you can go, and at the right
// what waits and you. Where you are is the one light shape in it: the page itself rises there, and slides along to the next
// place. What only this page has stands on the page. On a phone the frame says where you are and drops open; with `phone` the
// places go down to the thumb instead (ThumbBar), and the top edge has the way back.
import { useId, useRef, useState, type ReactNode } from 'react'
import { useKeyboardRoom, useListen } from '../hooks/page.ts'
import { useHang, useRise, useRoom, useTellFit } from './use-room.ts'
import { placeIcon } from './place-icon.tsx'
import { movePlace } from './move-place.ts'
import { inParts } from './in-parts.ts'
import { ChevronDown, ChevronLeft } from 'lucide-react'
import { BosFrame, Trunc, initials } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import { ThumbBar, type ThumbBarProps } from './thumb-bar.tsx'
import type { BosCommon } from '../core/types.ts'
import './loved.css'

export interface NotchPlace { id: string; label: string; /** The name in a phone's bar, where a long one has no room: ten letters or so. */ short?: string; icon?: ReactNode; menuIcon?: ReactNode; href?: string; onPick?: () => void; badge?: number; tag?: string; /** Not in the bar: only named there while you are in it (the settings). */ aside?: boolean; /** The part of the business it belongs to: behind More the places stand in columns, each under its part. */ part?: string; /** Put away by the person themselves: never in the row, always behind More. Give these last, with a part of their own. */ hidden?: boolean }
export interface NotchPanel { id: string; label: string; icon: ReactNode; open: boolean; onToggle: () => void; badge?: number }
export interface NotchPhone extends Pick<ThumbBarProps, 'first' | 'head' | 'onAgain'> {
  /** A page that takes the whole screen, like a talk: the bar at the thumb is away. */
  whole?: boolean
  /** A page title and its action in place of the desktop controls. */
  heading?: ReactNode
  drawn?: boolean
  /** One step into something: stands where the mark stands, and says where it leads. */
  back?: { label: string; onBack: () => void }
}
export interface NotchFrameProps extends BosCommon {
  /** `alone`: the mark says the name itself (a logo with the name in it), so the name is not written beside it. `short`: that logo for a phone's narrow bar. */
  brand: { name: string; mark?: ReactNode; href?: string; alone?: boolean; short?: ReactNode; /** Optional custom switcher control replacing the brand link. */ pick?: ReactNode }
  places: NotchPlace[]
  current: string | null
  /** What stands beside the page and can be put away. */
  panels?: NotchPanel[]
  /** At the right: a face that opens the account menu, a bell. */
  end?: ReactNode
  /** 'window' fills the browser and the page scrolls inside; 'box' takes the room it is given. */
  size?: 'window' | 'box'
  /** The page draws to the edge of the sheet and scrolls in its own panes; `--notch-clear` is the height the frame covers. */
  bleed?: boolean
  /** `div` round a page that has a `<main>` of its own. It is the same element either way, so that what is in it stays as it is. */
  page?: 'main' | 'div'
  /** The frame's ground: the look's colour at night, that colour itself, or pale. */
  frame?: 'night' | 'colour' | 'pale'
  /** What goes with you from page to page, like a call: the frame opens for it under the page. */
  foot?: ReactNode
  /** On a phone the places stand in a bar at the thumb. Left out, they are behind the button that says where you are. */
  phone?: NotchPhone
  /** Told how many places stand in the row, for whoever lets a person arrange them. */
  onFit?: (many: number) => void
  children: ReactNode
}

export function NotchFrame({ page = 'main', frame, brand, places, current, panels = [], end, size = 'window', bleed, foot, phone: thumb, onFit, status, why, onRetry, className, children }: NotchFrameProps) {
  const t = useBosT(), id = useId(), notch = useRef<HTMLElement>(null)
  useKeyboardRoom()
  const [open, setOpen] = useState(false), row = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null)
  // As many places as there is room for stand in a row, the same ones on every page. The others are behind More, which says where
  // you are when that is not in the row. A place that is never in the row (the settings) stands at its end while you are in it.
  const some = places.filter((place) => !place.aside && !place.hidden).slice(0, 80), away = places.filter((place) => !place.aside && place.hidden), list = [...some, ...away], asides = places.filter((place) => place.aside), words = [...list, ...asides].map((place) => `${place.label}${place.tag ?? ''}`).join('|'), { fit, phone } = useRoom(notch, `${words} ${panels.length} ${away.length} ${brand.name}`), folds = fit < 3
  const rest = folds ? [] : [...some.slice(fit), ...away], known = places.find((place) => place.id === current), behind = known && !some.slice(0, fit).includes(known) ? known : undefined, extra = behind && !folds && !rest.length ? behind : undefined
  const many = folds ? 0 : Math.min(fit, some.length)
  useTellFit(many, onFit)
  useRise(row, `${words} ${brand.name} ${fit} ${open}`, current)
  useHang(row, sheet, open && rest.length > 0)
  const shut = () => { setOpen(false); [...notch.current?.querySelectorAll<HTMLElement>('[aria-controls]') ?? []].find((one) => one.getClientRects().length || one.classList.contains('bos-notch-now'))?.focus() }
  useListen('pointerdown', (event) => { if (!notch.current?.contains(event.target as Node)) setOpen(false) }, open)
  useListen('keydown', (event) => { if (event.key === 'Escape') shut() }, open)
  const inner = (place: NotchPlace, menu: boolean) => <>{menu ? place.menuIcon ?? place.icon : thumb?.drawn ? placeIcon(place.id, place.icon) : place.icon}<span data-word={place.label}>{place.label}</span>{place.tag ? <em>{place.tag}</em> : null}{place.badge ? <i>{place.badge > 99 ? '99+' : place.badge}</i> : null}</>
  const link = (place: NotchPlace, menu = false) => place.href
    ? <a href={place.href} title={place.label} aria-current={place.id === current ? 'page' : undefined} onClick={(event) => { movePlace(event.currentTarget, place.id); setOpen(false); place.onPick?.() }}>{inner(place, menu)}</a>
    : <button type="button" title={place.label} aria-current={place.id === current ? 'page' : undefined} onClick={(event) => { movePlace(event.currentTarget, place.id); setOpen(false); place.onPick?.() }}>{inner(place, menu)}</button>
  const name = brand.alone ? <span className="bos-notch-alone">{phone && !thumb ? brand.short ?? brand.mark : brand.mark}</span> : <><span className="bos-notch-mark" aria-hidden="true">{brand.mark ?? initials(brand.name)}</span><Trunc className="bos-notch-name">{brand.name}</Trunc></>
  const low = phone ? thumb : undefined
  const waits = (some: NotchPlace[]) => (!open && some.some((place) => place.badge && place.id !== current) ? <i /> : null), toggle = { 'aria-expanded': open, onClick: () => setOpen(!open) }
  return (
    <div className={['bos bos-notch', className].filter(Boolean).join(' ')} data-size={size} data-frame={frame} data-low={low ? (low.whole ? 'whole' : '') : undefined}>
      <div className="bos-notch-row" ref={row}>
        {phone ? null : <div className="bos-notch-edge" aria-hidden="true"><i /><i /></div>}
        {low?.heading ?? <div className="bos-notch-bit bos-notch-out" data-at="start">{low?.back ? <button type="button" className="bos-notch-back" aria-label={`${t('notch.back')}: ${low.back.label}`} onClick={low.back.onBack}><ChevronLeft aria-hidden="true" /><span>{low.back.label}</span></button> : brand.pick ? brand.pick : brand.href ? <a href={brand.href} aria-label={brand.name}>{name}</a> : <span>{name}</span>}</div>}
        <nav ref={notch} className="bos-notch-bit" data-at="middle" data-open={open || undefined} data-many={folds ? 'true' : 'false'} aria-label={t('notch.places')} onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
          <button type="button" className={`bos-notch-now${phone ? ' bos-notch-out' : ''}`} data-here={folds && !phone ? '' : undefined} aria-controls={id} {...toggle}>{known?.icon}<span>{known?.label ?? t('notch.places')}</span><ChevronDown className="bos-notch-turn" aria-hidden="true" />{waits(list)}</button>
          <ul id={id} className={folds ? 'bos-notch-out' : undefined}>{list.map((place) => { const here = !folds && place.id === current && !rest.includes(place); return <li key={place.id} className={here ? undefined : 'bos-notch-out'} data-here={here ? '' : undefined} data-rest={rest.includes(place) || undefined} data-away={place.hidden || undefined}>{link(place, folds && open)}</li> })}
            {asides.map((place) => place === extra ? <li key={place.id} data-here="">{link(place)}</li> : <li key={place.id} data-aside=""><span className="bos-notch-aside" aria-hidden="true">{place.icon}<span>{place.label}</span></span></li>)}
            {panels.map((panel) => <li key={`panel ${panel.id}`} data-panel=""><button type="button" aria-pressed={panel.open} onClick={() => { setOpen(false); panel.onToggle() }}>{panel.icon}<span>{panel.label}</span>{panel.badge ? <i>{panel.badge}</i> : null}</button></li>)}</ul>
          {rest.length ? <div className={`bos-notch-rest${behind ? '' : ' bos-notch-out'}`}><button type="button" data-here={behind ? '' : undefined} aria-controls={`${id}-rest`} {...toggle}>{behind ? <>{behind.icon}<span>{behind.label}<span className="sr-only">, {t('notch.more')}</span></span></> : <span>{t('notch.more')}</span>}<ChevronDown className="bos-notch-turn" aria-hidden="true" />{waits(rest)}</button>{open ? <div ref={sheet} className="bos-notch-all bos-notch-out" data-parts={rest.some((place) => place.part) || undefined}><ul id={`${id}-rest`}>{inParts(rest).map(([part, some]) => part ? <li key={part} className="bos-notch-part" data-away={some[0]!.hidden || undefined}><b>{part}</b><ul>{some.map((place) => <li key={place.id}>{link(place, true)}</li>)}</ul></li> : some.map((place) => <li key={place.id}>{link(place, true)}</li>))}</ul></div> : null}</div> : null}
        </nav>
        {!low?.heading && (panels.length || end) ? <div className="bos-notch-bit bos-notch-out" data-at="end">
          {panels.length ? <div className="bos-notch-panels" role="group" aria-label={t('notch.panels')}>{panels.map((panel) => <button key={panel.id} type="button" aria-pressed={panel.open} aria-label={`${panel.label}${panel.badge ? `, ${panel.badge}` : ''}`} title={panel.label} onClick={panel.onToggle}>{panel.icon}{panel.badge ? <i /> : null}</button>)}</div> : null}
          {end}
        </div> : null}
      </div>
      <div role={page === 'main' ? 'main' : undefined} className="bos-notch-page" data-bleed={bleed || undefined}><BosFrame status={status} why={why} onRetry={onRetry} label={t('notch.page')} height={280}>{() => children}</BosFrame></div>
      {foot ? <div className="bos-notch-foot">{foot}</div> : null}
      {low && !low.whole ? <ThumbBar places={places} current={current} panels={panels} compact={!!low.heading} first={low.first} head={low.head} onAgain={low.onAgain} /> : null}
    </div>
  )
}
