// origin: siso build. What can be changed on a brand's front: its look, its colour, and every section in a line, to turn on, to order and to word. The page "Shop"
// and the bench of the samples both stand on these. They write a `Front` and nothing else.
import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, GripVertical, Plus, Trash2 } from 'lucide-react'
import { Select, Switch } from '@siso-blocks/bos/ui'
import { Glyph } from '../base/glyph.tsx'
import type { Lang } from '../base/model.ts'
import { ABOUT, KINDS, SHAPES, change, drop, lacks, move, put, sayOf, turn, wayOf, type Front, type Say, type Section, type SectionKind, type Where, reword } from './front.ts'
import { LOOKS, LOOK_IDS, type LookId } from './looks.ts'
import '../shop-desk/desk.css'

const en = {
  title: 'Your shop', home: 'Front page', item: 'Page of a thing', look: 'Look', day: 'Light', night: 'Dark', own: 'Your colour', plain: 'Its own', sections: 'Sections', up: 'Up', down: 'Down', on: 'Show {name}', open: 'Change {name}', words: { over: 'Small line above', title: 'Title', say: 'Text' }, light: 'Put a word between *stars* to light it up.',
  shape: 'Shape', add: 'Add a section', away: 'Take it away', drag: 'Move {name}', computer: 'Computer', phone: 'Phone', age: 'Ask for the age first', from: 'From', years: 'years',
  lacks: { goods: 'It needs things to sell.', shot: 'It needs a picture.', items: 'There is nothing in it yet.', deal: 'It needs a price for several.', plan: 'It needs a rewards card.', ask: 'It needs questions.' },
  shapes: { beside: 'On the picture', apart: 'Picture at the side', full: 'Whole screen', night: 'In a frame', cards: 'Cards', wall: 'Wall of pictures', glow: 'Soft cards', pinned: 'Held still', scratch: 'Rub it free', ten: 'Ten seconds', jars: 'Three jars', list: 'What was tested', without: 'What is not in it', ledger: 'Thin lines', boxes: 'Boxes' } as Record<string, string>,
}
const vi: typeof en = {
  title: 'Cửa hàng của bạn', home: 'Trang đầu', item: 'Trang từng món', look: 'Phong cách', day: 'Sáng', night: 'Tối', own: 'Màu của bạn', plain: 'Màu có sẵn', sections: 'Các phần', up: 'Lên', down: 'Xuống', on: 'Hiện {name}', open: 'Sửa {name}', words: { over: 'Dòng nhỏ phía trên', title: 'Tiêu đề', say: 'Nội dung' }, light: 'Đặt chữ giữa hai dấu *sao* để làm nổi.',
  shape: 'Kiểu', add: 'Thêm một phần', away: 'Bỏ phần này', drag: 'Di chuyển {name}', computer: 'Máy tính', phone: 'Điện thoại', age: 'Hỏi tuổi trước', from: 'Từ', years: 'tuổi',
  lacks: { goods: 'Cần có món để bán.', shot: 'Cần một tấm hình.', items: 'Chưa có gì trong đó.', deal: 'Cần giá khi mua nhiều.', plan: 'Cần thẻ tích điểm.', ask: 'Cần câu hỏi.' },
  shapes: { beside: 'Chữ trên hình', apart: 'Hình một bên', full: 'Cả màn hình', night: 'Trong khung', cards: 'Thẻ', wall: 'Tường hình', glow: 'Thẻ mềm', pinned: 'Đứng yên', scratch: 'Cào thẻ', ten: 'Mười giây', jars: 'Ba chiếc hũ', list: 'Đã thử gì', without: 'Không có gì', ledger: 'Dòng mảnh', boxes: 'Ô' },
}
export const wordsOf = (ui: Lang) => (ui === 'vi' ? vi : en)
const name = (text: string, one: string) => text.replace('{name}', one)


/** Kept when it is left, so that a half word is never sent. */
export function Text({ value, onKeep, rows, label }: { value: string; onKeep: (text: string) => void; rows?: number; label?: string }) {
  const [typed, setTyped] = useState<string | null>(null), keep = () => { if (typed !== null && typed !== value) onKeep(typed); setTyped(null) }
  return <textarea rows={rows ?? 1} aria-label={label} value={typed ?? value} onChange={(e) => setTyped(e.target.value)} onBlur={keep} />
}
export interface Change { front: Front; /** The language its words are written in. */ lang: Lang; /** The language of the page. */ ui: Lang; write: (front: Front) => void }
export function Looks({ front, ui, onPick, children }: { front?: Front; ui: Lang; onPick: (id: LookId) => void; children?: ReactNode }) {
  return <div className="ws-shop-looks">{children}{LOOK_IDS.map((id) => { const one = LOOKS[id], c = one[one.mode]; return <button key={id} type="button" aria-pressed={front?.look === id} onClick={() => onPick(id)}><i aria-hidden="true" style={{ background: c.paper, color: c.ink, fontWeight: Number(one.letters.heavy) }}>Aa<u style={{ background: c.accent }} /><u style={{ background: c.lamp }} /></i><b>{one.name[ui]}</b></button> })}</div>
}
export function Dress({ front, ui, write }: Omit<Change, 'lang'>) {
  const t = wordsOf(ui), look = LOOKS[front.look], mode = front.mode ?? look.mode
  return <div className="ws-shop-dress"><div className="ws-shop-two" role="group" aria-label={t.look}>{(['light', 'dark'] as const).map((one) => <button key={one} type="button" aria-pressed={mode === one} onClick={() => write({ ...front, mode: one })}>{one === 'light' ? t.day : t.night}</button>)}</div>
          <label className="ws-shop-own"><input type="color" value={front.accent ?? look[mode].accent} onChange={(e) => write({ ...front, accent: e.target.value })} /><span>{t.own}</span></label>{front.accent ? <button type="button" className="ws-quiet" onClick={() => { const { accent: _, ...rest } = front; write(rest) }}>{t.plain}</button> : null}</div>
}
export function Age({ front, ui, write }: Omit<Change, 'lang'>) {
  const t = wordsOf(ui)
  return <div className="ws-shop-age"><Switch checked={!!front.gate} label={t.age} onCheckedChange={(on: boolean) => { const { gate: _, ...rest } = front; write(on ? { ...rest, gate: { age: 18 } } : rest) }} />{front.gate ? <label><span>{t.from}</span><input type="number" min={1} max={99} value={front.gate.age} onChange={(e) => { const age = Math.round(Number(e.target.value)); if (age >= 1 && age <= 99) write({ ...front, gate: { ...front.gate, age } }) }} /><span>{t.years}</span></label> : null}</div>
}
/** `more`: what else can be changed on a section that is open. `never`: kinds this shop cannot keep, so they are not offered. */
export function Sections({ front, lang, ui, write, see, more, never = [], onWhere }: Change & { see: (id: string) => void; more?: (one: Section, put: (part: Partial<Omit<Section, 'id' | 'kind'>>) => void) => ReactNode; never?: SectionKind[]; onWhere?: (where: Where) => void }) {
  const t = wordsOf(ui), [where, stand] = useState<Where>('home'), [open, show] = useState(''), [held, hold] = useState(''), [over, aim] = useState(''), [adds, setAdds] = useState(false), all = front[where]
  const spot = (id: string) => { show(open === id ? '' : id); see(id) }, step = (one: Section, by: number) => { write(move(front, where, one.id, all.indexOf(one) + by)); see(one.id) }
  const add = (kind: SectionKind) => { let n = 1; while (all.some((one) => one.id === `${kind}-${n}`)) n++; const id = `${kind}-${n}`; write(put(front, where, { id, kind, on: true, title: { ...ABOUT[kind].name } })); show(id); setAdds(false); see(id) }
  return <div className="ws-shop-sections"><div className="ws-shop-two" role="group" aria-label={t.sections}>{(['home', 'item'] as const).map((one) => <button key={one} type="button" aria-pressed={where === one} onClick={() => { stand(one); show(''); onWhere?.(one) }}>{t[one]}</button>)}</div>
        <ol className="ws-shop-parts">{all.map((one, n) => { const about = ABOUT[one.kind], called = about.name[ui], needs = lacks(front, one), shapes = SHAPES[one.kind] ?? [], line = sayOf(one.title, lang).replace(/\*|\n/g, (c) => (c === '\n' ? ' ' : ''))
          return <li key={one.id} data-shows={open === one.id || undefined} data-off={!one.on || undefined} data-held={held === one.id || undefined} data-aim={over === one.id && held !== one.id ? (all.findIndex((each) => each.id === held) < n ? 'after' : 'before') : undefined} onDragOver={(e) => { if (held) { e.preventDefault(); if (over !== one.id) aim(one.id) } }} onDrop={(e) => { e.preventDefault(); if (held && held !== one.id) { write(move(front, where, held, n)); see(held) } hold(''); aim('') }}>
            <div className="ws-shop-part"><span className="ws-shop-grip" draggable aria-hidden="true" title={name(t.drag, called)} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', one.id); hold(one.id) }} onDragEnd={() => { hold(''); aim('') }}><GripVertical /></span>
              <button type="button" className="ws-shop-name" aria-expanded={open === one.id} aria-label={name(t.open, called)} onClick={() => spot(one.id)}><Glyph icon={about.icon} or="Layers" size={18} /><span><b>{called}</b><small>{needs ? t.lacks[needs] : line || about.what[ui]}</small></span></button>
              <Switch checked={one.on} hideLabel label={name(t.on, called)} onCheckedChange={(on: boolean) => { write(turn(front, where, one.id, on)); if (on) see(one.id) }} /></div>
            {open === one.id ? <div className="ws-shop-open">
              {shapes.length > 1 ? <label><span>{t.shape}</span><Select value={wayOf(one)} onChange={(e) => { write(change(front, where, one.id, { way: e.target.value })); see(one.id) }}>{shapes.map((way) => <option key={way} value={way}>{t.shapes[way] ?? way}</option>)}</Select></label> : null}
              {(['over', 'title', 'say'] as const).map((part) => <label key={part}><span>{t.words[part]}</span><Text rows={part === 'over' ? 1 : 2} value={sayOf(one[part], lang)} onKeep={(text) => write(change(front, where, one.id, { [part]: reword(one[part], lang, text) }))} /></label>)}<p>{t.light}</p>{more?.(one, (part) => write(change(front, where, one.id, part)))}
              <div><button type="button" className="ws-quiet" disabled={!n} onClick={() => step(one, -1)}><ChevronUp aria-hidden="true" />{t.up}</button><button type="button" className="ws-quiet" disabled={n === all.length - 1} onClick={() => step(one, 1)}><ChevronDown aria-hidden="true" />{t.down}</button><button type="button" className="ws-quiet" onClick={() => { write(drop(front, where, one.id)); show('') }}><Trash2 aria-hidden="true" />{t.away}</button></div></div> : null}</li> })}</ol>
        <button type="button" className="ws-shop-add" aria-expanded={adds} onClick={() => setAdds(!adds)}><Plus aria-hidden="true" />{t.add}</button>
        {adds ? <ul className="ws-shop-adds">{KINDS.filter((kind) => !never.includes(kind)).map((kind) => <li key={kind}><button type="button" onClick={() => add(kind)}><Glyph icon={ABOUT[kind].icon} or="Layers" size={18} /><span><b>{ABOUT[kind].name[ui]}</b><small>{ABOUT[kind].what[ui]}</small></span></button></li>)}</ul> : null}</div>
}
