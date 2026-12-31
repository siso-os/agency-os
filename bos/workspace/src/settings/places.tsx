// origin: siso build. The blocks this workspace is made of, as a wall of bricks: press one and it clicks in or comes out. What only this business
// has stands on top, in its own colour. The bar above changes with it at once.
import type { ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { useBox, useHouse } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import type { MenuGroup } from '../base/kind.ts'
import type { Tone } from '../base/model.ts'
import { groupName, placeLine, WALL } from '../base/wall.ts'
import { words } from '../base/words.ts'
import { PagePicture } from '../base/art.tsx'
import type { Module } from '../modules.tsx'
import { insteadOf, isOn, turned, type Block } from '../own/block.ts'
import { OWN } from '../own/find.ts'
import { Firsts } from '../roles/first.tsx'
import './places.css'

const useT = words(
  { line: 'Press a block to click it in or take it out. Nothing inside it is lost.', by: '{it} does this now', always: 'Always there', of: 'in use, of', own: 'Only yours' },
  { line: 'Bấm một khối để lắp vào hoặc tháo ra. Dữ liệu bên trong vẫn còn.', by: '{it} đang làm việc này', always: 'Luôn có', of: 'đang dùng, trong', own: 'Của riêng bạn' },
)
const TONES: Record<MenuGroup, Tone> = { day: 'action', keep: 'info', sell: 'ok', shelf: 'info', purse: 'ok', push: 'warn', team: 'warn', self: 'neutral' }

export function Blocks({ modules, own: ownSet = OWN }: { modules: Module[]; own?: ReadonlySet<string> }) {
  const box = useBox(), house = useHouse(), t = useT(), lang = house.lang === 'vi' ? 'vi' : 'en', all = modules.filter((one) => !one.aside && house.shut?.[one.id] === undefined), wallIds = new Set(WALL.flatMap(([, ids]) => ids)), own = all.filter((one) => ownSet.has(one.id) && !wallIds.has(one.id)), known = new Set([...own.map((one) => one.id), ...wallIds])
  const on = (id: string) => isOn(house, id) && !insteadOf(modules, house, id), turn = (id: string) => box.patch('house', 'house', { places: turned(modules, house, id, !isOn(house, id)) })
  const says = (one: Module) => { const by = insteadOf(modules, house, one.id); return by ? t.by.replace('{it}', by.label) : one.line ?? placeLine(one.id, lang) }
  const row = (name: string, tone: Tone, blocks: Module[], mine = false): ReactNode => blocks.length ? <section key={name}><h3>{name}</h3><ul style={TONE[tone]} data-own={mine || undefined}>{blocks.map((one) => <li key={one.id}>
    <button type="button" className="ws-brick" role="switch" aria-checked={on(one.id)} aria-label={one.label} aria-describedby={`brick-${one.id}`} disabled={one.id === 'home' || !!insteadOf(modules, house, one.id)} onClick={() => turn(one.id)}><i aria-hidden="true"><PagePicture id={one.id} icon={one.icon} size={36} />{on(one.id) || insteadOf(modules, house, one.id) ? null : <Plus />}</i><b>{one.label}</b><small id={`brick-${one.id}`}>{says(one)}</small></button></li>)}</ul></section> : null
  return <div className="ws-bricks"><p><b>{all.filter((one) => on(one.id)).length}</b> {t.of} {all.length}. {t.line}</p>
    {row(t.own, 'action', own, true)}{WALL.map(([group, ids]) => row(groupName(group, lang), TONES[group], ids.flatMap((id) => all.find((one) => one.id === id) ?? [])))}{row(groupName('more', lang), 'neutral', all.filter((one) => !known.has(one.id)))}
    <Firsts modules={all.filter((one) => on(one.id))} />
  </div>
}
