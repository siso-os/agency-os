// origin: siso build. A switcher outside the hosted app's viewport, even on a phone.
import { useState, type ReactNode } from 'react'
import { ChevronDown, LayoutGrid } from 'lucide-react'
import type { NotchPlace } from '@siso-blocks/bos'
import { words } from '../base/words.ts'
import './places-bar.css'

const useT = words({ places: 'Workspace' }, { places: 'Các mục' })
export function PlacesBar({ current, phone, places, brand }: { current: string; phone: boolean; places: NotchPlace[]; brand?: ReactNode }) {
  const [open, setOpen] = useState(false), t = useT()
  const links = places.filter(p => !p.aside && p.id !== current && (p.href || p.onPick))
  const home = links.find(p => p.id === 'home')
  const link = (p: NotchPlace) => p.href
    ? <a key={p.id} href={p.href} onClick={p.onPick}>{p.icon}{p.label}</a>
    : <button type="button" key={p.id} onClick={p.onPick}>{p.icon}{p.label}</button>
  return <nav className="ws-places-bar" aria-label={t.places} data-phone={phone || undefined}>
    {brand && <a className="ws-places-brand" href={home?.href}>{brand}</a>}
    {phone ? <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><LayoutGrid />{t.places}<ChevronDown /></button>
      : <a href={home?.href ?? '#/home'}><LayoutGrid />{t.places}</a>}
    {!phone || open ? <div>{links.filter(p => phone || p !== home).map(link)}</div> : null}
  </nav>
}
