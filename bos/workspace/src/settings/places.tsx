// origin: siso build. The blocks this workspace is made of, as a wall of bricks: press one and it clicks in or comes out. What only this business
// has stands on top, in its own colour. The bar above changes with it at once.
import type { ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { useBox, useHouse } from '../base/box.ts'
import { GATHERED_GROUPS, gatheredLine } from '../base/gather-said.ts'
import { TONE } from '../base/glyph.tsx'
import type { Tone } from '../base/model.ts'
import { words } from '../base/words.ts'
import { PagePicture } from '../base/art.tsx'
import type { Module } from '../modules.tsx'
import { insteadOf, isOn, turned, type Block } from '../own/block.ts'
import { OWN } from '../own/find.ts'
import { Firsts } from '../roles/first.tsx'
import './places.css'

const useT = words(
  { line: 'Press a block to click it in or take it out. Nothing inside it is lost.', by: '{it} does this now', always: 'Always there', of: 'in use, of', own: 'Only yours', day: 'Every day', keep: 'What you keep', sell: 'Customers', shelf: 'Goods', purse: 'Money', push: 'Getting known', team: 'The team', self: 'Runs by itself', more: 'More',
    cash: 'Every bit of money, in and out', home: 'What matters today', dayLine: 'What to do, in order', tables: 'All you keep count of', calls: 'Whom to ring today', shop: 'Your goods, for sale on the web', posts: 'Write posts and see the week', adverts: 'What to change today, and why', words: 'Words for what you sell, in batches', yes: 'What waits for a yes', people: 'Who works here, who leads', talk: 'Rooms and messages', company: 'Every department at a glance', agents: 'Helpers that do jobs', paper: 'The news of yesterday', story: 'Your day as a short film' },
  { line: 'Bấm một khối để lắp vào hoặc tháo ra. Dữ liệu bên trong vẫn còn.', by: '{it} đang làm việc này', always: 'Luôn có', of: 'đang dùng, trong', own: 'Của riêng bạn', day: 'Hằng ngày', keep: 'Những gì bạn lưu', sell: 'Khách hàng', shelf: 'Hàng hoá', purse: 'Tiền', push: 'Quảng bá', team: 'Cả nhóm', self: 'Tự chạy', more: 'Khác',
    cash: 'Mọi khoản thu và chi', home: 'Việc quan trọng hôm nay', dayLine: 'Việc cần làm, theo thứ tự', tables: 'Mọi thứ cần theo dõi', calls: 'Hôm nay gọi cho ai', shop: 'Bán hàng của bạn trên web', posts: 'Viết bài và xem cả tuần', adverts: 'Hôm nay nên sửa gì, vì sao', words: 'Mô tả sản phẩm, viết theo đợt', yes: 'Việc chờ bạn duyệt', people: 'Ai làm ở đây, ai phụ trách', talk: 'Phòng và tin nhắn', company: 'Xem toàn bộ các phòng ban', agents: 'Trợ lý làm việc thay bạn', paper: 'Tin của hôm qua', story: 'Một ngày thành phim ngắn' },
)
type Said = keyof ReturnType<typeof useT>
const WALL: [name: 'day' | 'keep' | 'sell' | 'shelf' | 'purse' | 'push' | 'team' | 'self', tone: Tone, blocks: string[]][] = ([
  ['day', 'action', ['home', 'day']],
  ['keep', 'info', ['tables']],
  ['sell', 'ok', ['shop', 'calls']],
  ['shelf', 'info', ['words']],
  ['purse', 'ok', ['cash', 'yes']],
  ['push', 'warn', ['posts', 'adverts']],
  ['team', 'warn', ['company', 'people', 'talk']],
  ['self', 'neutral', ['agents', 'paper', 'story']],
] as const).map(([name, tone, ids]) => [name, tone, [...ids, ...GATHERED_GROUPS[name]]])

export function Blocks({ modules, own: ownSet = OWN }: { modules: Module[]; own?: ReadonlySet<string> }) {
  const box = useBox(), house = useHouse(), t = useT(), all = modules.filter((one) => !one.aside && house.shut?.[one.id] === undefined), wallIds = new Set(WALL.flatMap(([, , ids]) => ids)), own = all.filter((one) => ownSet.has(one.id) && !wallIds.has(one.id)), known = new Set([...own.map((one) => one.id), ...wallIds])
  const on = (id: string) => isOn(house, id) && !insteadOf(modules, house, id), turn = (id: string) => box.patch('house', 'house', { places: turned(modules, house, id, !isOn(house, id)) })
  const says = (one: Module) => { const by = insteadOf(modules, house, one.id); return by ? t.by.replace('{it}', by.label) : one.line ?? gatheredLine(one.id, house.lang === 'vi' ? 'vi' : 'en') ?? (one.id === 'day' ? t.dayLine : known.has(one.id) ? t[one.id as Said] : '') }
  const row = (name: string, tone: Tone, blocks: Module[], mine = false): ReactNode => blocks.length ? <section key={name}><h3>{name}</h3><ul style={TONE[tone]} data-own={mine || undefined}>{blocks.map((one) => <li key={one.id}>
    <button type="button" className="ws-brick" role="switch" aria-checked={on(one.id)} aria-label={one.label} aria-describedby={`brick-${one.id}`} disabled={one.id === 'home' || !!insteadOf(modules, house, one.id)} onClick={() => turn(one.id)}><i aria-hidden="true"><PagePicture id={one.id} icon={one.icon} size={36} />{on(one.id) || insteadOf(modules, house, one.id) ? null : <Plus />}</i><b>{one.label}</b><small id={`brick-${one.id}`}>{says(one)}</small></button></li>)}</ul></section> : null
  return <div className="ws-bricks"><p><b>{all.filter((one) => on(one.id)).length}</b> {t.of} {all.length}. {t.line}</p>
    {row(t.own, 'action', own, true)}{WALL.map(([name, tone, ids]) => row(t[name], tone, ids.flatMap((id) => all.find((one) => one.id === id) ?? [])))}{row(t.more, 'neutral', all.filter((one) => !known.has(one.id)))}
    <Firsts modules={all.filter((one) => on(one.id))} />
  </div>
}
