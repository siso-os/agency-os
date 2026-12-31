// origin: siso build. A ready-made business on the wall: its place as a picture, what it is, and what it keeps.
import { PagePicture } from '../base/art.tsx'
import { useHouse } from '../base/box.ts'
import { Ground } from '../base/parts.tsx'
import { to } from '../base/words.ts'
import type { Ready } from './list.ts'
import './ready.css'

const pageFor: Record<string, string> = {
  shop: 'shop', bikes: 'making', nursery: 'goods', roastery: 'stock', restaurant: 'till', salon: 'calendar',
  builders: 'company', studio: 'studio', vet: 'care', groomer: 'people', law: 'retainer', lettings: 'home',
  gym: 'coach', events: 'shows', vans: 'deliver', cleaning: 'checks',
}
export function ReadyCard({ one }: { one: Ready }) {
  const { lang } = useHouse(), at = lang === 'vi' ? 1 : 0
  return <a className="ws-trade-card" href={to('begin', one.id)}><Ground cover={one.picture} deep /><span className="ws-trade-card-head"><PagePicture id={pageFor[one.id] ?? 'begin'} size={28} /><b>{one.trade[at]}</b></span><small>{one.line[at]}</small></a>
}
