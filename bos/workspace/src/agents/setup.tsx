// origin: siso build. A business an agent set up, or wants to: its face in its own colours, its tables as they stand, its rooms and its
// checklists. Every table opens, whether it is there yet or not.
import { Suspense } from 'react'
import { LogoMark, isWord, worn, usePageMode } from '@siso-blocks/bos'
import { BoxContext, useBox } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Checklist, Deed, Kind, Kinds, Part, Room, Screen, Table } from '../base/model.ts'
import { Ground, groundSide } from '../base/parts.tsx'
import { to, words } from '../base/words.ts'
import { sayRepeat } from '../calendar/say.ts'
import { dressedIn, foresee, MADE } from '../hands/foresee.ts'
import { useFinishedLogo } from '../settings/finish-logo.ts'
import { readyOf } from '../ready/at.ts'
import { TableCard } from '../tables/card.tsx'
import { late } from '../base/late.ts'

const Shop = late(() => import('../outside/glimpse.tsx'), 'large'), Screens = late(() => import('../screens/glimpse.tsx'), 'large'), Figures = late(() => import('../numbers/glimpse.tsx'), 'large'), Scene = late(() => import('../settings/scene.tsx'), 'large')

const useT = words({ more: 'more', rooms: 'Rooms', lists: 'Checklists', by: 'by', shop: 'What customers see', figures: 'How it goes' }, { more: 'việc nữa', rooms: 'Phòng', lists: 'Danh sách việc', by: 'trước', shop: 'Khách hàng nhìn thấy', figures: 'Tình hình' })
/** What the page of a deed still has to tell one by one. */
export const besides = (deed: Deed) => { const drawn = new Set(deed.changes.flatMap((one) => (one.of === 'screen' && !one.was ? [one.item] : []))); return deed.changes.filter((one) => one.of !== 'house' && !(one.now && !one.was && ((MADE as readonly Kind[]).includes(one.of) || drawn.has(one.of === 'part' ? (one.now as Part).screen : one.item)))) }

export function SetUp({ deed }: { deed: Deed }) {
  const here = useBox(), t = useT(), dark = usePageMode() === 'dark', done = deed.state === 'done', box = done ? here : foresee(here, deed), house = box.one('house', 'house')!, dressed = deed.changes.some((one) => one.of === 'house')
  useFinishedLogo(done ? undefined : box)
  const made = <K extends Kind>(of: K) => deed.changes.flatMap((one) => { const item = one.of === of && !one.was && one.now ? box.one(of, one.item) : undefined; return item ? [item as Kinds[K]] : [] }), tables: Table[] = made('table'), rooms: Room[] = made('room'), lists: Checklist[] = made('list'), shop = made('site').some((one) => one.kind === 'front'), panel = made('panel')[0], screens: Screen[] = made('screen')
  return (
    <BoxContext value={box}>
      <div className="ws-setup" {...worn(house.look, house.letters, house)}>
        {dressedIn(deed.changes) ? <Suspense><Scene look={house.look} dark={dark} /></Suspense> : dressed ? <div className="ws-setup-face" data-side={house.ground.startsWith('drawn:') ? 'dark' : groundSide(house.ground)}><Ground cover={house.ground} deep /><div>{house.logo ? <LogoMark of={house.logo} on="night" name={house.name} size={isWord(house.logo) ? 34 : 48} /> : house.mark ? <i><Glyph icon={house.mark} size={26} /></i> : null}{isWord(house.logo) ? <h2 className="sr-only">{house.name}</h2> : <h2>{house.name}</h2>}{house.line ? <p>{house.line}</p> : null}</div></div> : null}
        {screens.length ? <Suspense><Screens screens={screens} at={(id) => (done || readyOf(id) ? to('screens', id) : undefined)} /></Suspense> : null}
        <div className="ws-table-cards">{tables.map((table) => <TableCard key={table.id} table={table} rows={box.all('row').filter((row) => row.table === table.id && !row.bin)} />)}</div>
        {shop ? <section><h3>{t.shop}</h3><Suspense><Shop /></Suspense></section> : null}
        {panel ? <section><h3>{t.figures}</h3><Suspense><Figures panel={panel.id} /></Suspense></section> : null}
        {lists.length ? <section><h3>{t.lists}</h3><ul className="ws-setup-lists">{lists.map((one) => <li key={one.id}><b><Glyph icon={one.icon} size={18} tile />{done ? <a href={to('checks', one.id)}>{one.name}</a> : one.name}</b><small>{[sayRepeat(one.repeat, one.start, house.lang), one.time ? `${t.by} ${one.time}` : ''].filter(Boolean).join(', ')}</small><ol>{one.steps.slice(0, 4).map((step) => <li key={step.id}><i aria-hidden="true" />{step.words}</li>)}</ol>{one.steps.length > 4 ? <small>+ {one.steps.length - 4} {t.more}</small> : null}</li>)}</ul></section> : null}
        {rooms.length ? <section><h3>{t.rooms}</h3><ul className="ws-setup-rooms">{rooms.map((one) => <li key={one.id}><b># {done ? <a href={to('talk', one.id)}>{one.name}</a> : one.name}</b>{one.about ? <span>{one.about}</span> : null}</li>)}</ul></section> : null}
      </div>
    </BoxContext>
  )
}
