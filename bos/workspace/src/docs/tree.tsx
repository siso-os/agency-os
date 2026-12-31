// origin: siso build. The pages, inside each other. Drag one between two others or onto another, with a mouse or a
// finger held on it; the arrow keys walk the tree, and with Alt they take the page along.
import { useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Archive, ChevronRight, Ellipsis, Files, FileText, LayoutTemplate, Move, Plus, Star, Trash2 } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@siso-blocks/bos/ui'
import { useReadable } from './use-readable.ts'
import { useBox } from '../base/box.ts'
import type { Doc } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to, words } from '../base/words.ts'
import { binDoc, copyDoc, fits, makeDoc, moveDoc, placeDoc, shelveDoc, stepDoc, trail, under, type How } from './pages.ts'
import { focusOn, useDrag } from './use-drag.ts'

const useT = words(
  { starred: 'Starred', pages: 'Pages', add: 'New page', inside: 'New page inside', more: 'More', untitled: 'Untitled', copy: 'Copy', copyOf: 'Copy of', bin: 'Throw away', star: 'Star', unstar: 'Take the star off', thrown: 'Thrown away', all: 'All pages', move: 'Move to', top: 'Not inside another page', shelve: 'Put on the shelf', open: 'Show what is inside', shut: 'Hide what is inside' },
  { starred: 'Đánh dấu sao', pages: 'Trang', add: 'Trang mới', inside: 'Trang mới bên trong', more: 'Thêm', untitled: 'Chưa đặt tên', copy: 'Sao chép', copyOf: 'Bản sao của', bin: 'Bỏ vào thùng rác', star: 'Đánh dấu sao', unstar: 'Bỏ sao', thrown: 'Thùng rác', all: 'Tất cả trang', move: 'Chuyển đến', top: 'Không nằm trong trang nào', shelve: 'Cất lên kệ', open: 'Hiện các trang bên trong', shut: 'Ẩn các trang bên trong' },
)
const WAYS: Record<string, 'up' | 'down' | 'in' | 'out'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'in', ArrowLeft: 'out' }
const kept = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem('ws-open-pages') ?? '[]') as string[]) } catch { return new Set() } }

export function Tree({ current }: { current: string | null }) {
  const box = useBox(), t = useT(), docs = useReadable(), tops = under(docs, null), stars = docs.filter((one) => one.star).sort((a, z) => a.title.localeCompare(z.title))
  const [open, setOpen] = useState(kept), [seen, setSeen] = useState<string | null>(null), [moving, setMoving] = useState<string | null>(null), [asked, setAsked] = useState<string | null>(null)
  // The page being read is always shown where it stands.
  if (current && seen !== current) { setSeen(current); const doc = box.one('doc', current); if (doc) { const way = trail(box, doc); if (way.some((one) => !open.has(one.id))) setOpen(new Set([...open, ...way.map((one) => one.id)])) } }
  const turn = (id: string, on = !open.has(id)) => { const next = new Set(open); if (on) next.add(id); else next.delete(id); setOpen(next); try { localStorage.setItem('ws-open-pages', JSON.stringify([...next])) } catch { /* A browser that keeps nothing still shows the tree. */ } }
  const add = (parent: string | null) => { const doc = makeDoc(box, { parent }); if (parent) turn(parent, true); go('docs', doc.id) }
  const place = (id: string, on: string, how: How) => { if (placeDoc(box, id, on, how) && how === 'in') turn(on, true) }
  const { taken, onPointerDown } = useDrag({ can: (id, on, how) => fits(box, id, how === 'in' ? on : box.one('doc', on)?.parent ?? null), drop: place, open: (id) => turn(id, true) }), aim = taken?.aim, held = taken && box.one('doc', taken.id)
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    const nav = event.currentTarget, at = (event.target as HTMLElement).closest<HTMLElement>('[data-page]'), all = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-page]')], way = WAYS[event.key]
    if (!at || !way) return
    const id = at.dataset.page!, doc = box.one('doc', id), go = (to?: HTMLElement | null) => to?.focus(), shown = open.has(id) && under(docs, id).length > 0
    event.preventDefault()
    if (event.altKey) { if (stepDoc(box, id, way)) { const parent = box.one('doc', id)?.parent; if (parent) turn(parent, true); focusOn(nav, id) } }
    else if (way === 'down') go(all[all.indexOf(at) + 1]); else if (way === 'up') go(all[all.indexOf(at) - 1])
    else if (way === 'in') { if (shown) go(all[all.indexOf(at) + 1]); else turn(id, true) }
    else if (shown) turn(id, false); else go(all.find((one) => one.dataset.page === doc?.parent))
  }
  const line = (doc: Doc, deep: number, flat = false) => {
    const kids = under(docs, doc.id), shown = !flat && open.has(doc.id)
    return (
      <li key={doc.id}>
        <div className="ws-leaf" data-on={doc.id === current || undefined} data-aim={!flat && aim?.id === doc.id ? aim.how : undefined} data-held={taken?.id === doc.id || undefined} data-drag={flat ? undefined : doc.id} data-open={(shown && kids.length > 0) || undefined} style={{ '--deep': deep } as object}>
          {!flat && kids.length ? <button type="button" className="ws-turn" aria-expanded={shown} aria-label={shown ? t.shut : t.open} onClick={() => turn(doc.id)}><ChevronRight aria-hidden="true" /></button> : <i />}
          <a href={to('docs', doc.id)} data-page={doc.id} aria-current={doc.id === current ? 'page' : undefined} draggable={false}><Glyph icon={doc.icon} size={16} /><span>{doc.title || t.untitled}</span></a>
          {!flat && moving === doc.id ? <Pop open onOpen={(on) => { if (!on) setMoving(null) }} label={t.move} trigger={<button type="button" className="ws-leaf-here" tabIndex={-1} aria-hidden="true" />}><PickList label={t.move} items={[{ id: '', label: t.top, mark: <Files aria-hidden="true" /> }, ...docs.filter((one) => fits(box, doc.id, one.id) && one.id !== doc.parent).map((one) => ({ id: one.id, label: one.title || t.untitled, line: trail(box, one).map((up) => up.title || t.untitled).join(' / ') || undefined, mark: <Glyph icon={one.icon} size={18} /> }))]} onPick={(id) => { setMoving(null); moveDoc(box, doc.id, id || null, null); if (id) turn(id, true) }} /></Pop> : null}
          <span className="ws-leaf-do" data-kept={asked === `${flat}${doc.id}` || undefined}>
            <DropdownMenu onOpenChange={(on) => setAsked(on ? `${flat}${doc.id}` : null)}><DropdownMenuTrigger aria-label={`${t.more}: ${doc.title || t.untitled}`}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger><DropdownMenuContent align="start" className="ws-menu">
              <DropdownMenuItem onClick={() => box.patch('doc', doc.id, { star: !doc.star })}><Star />{doc.star ? t.unstar : t.star}</DropdownMenuItem>
              {flat ? null : <DropdownMenuItem onClick={() => setMoving(doc.id)}><Move />{t.move}</DropdownMenuItem>}
              <DropdownMenuItem onClick={() => { const copy = copyDoc(box, doc.id, `${t.copyOf} ${doc.title || t.untitled}`); if (copy) go('docs', copy.id) }}><LayoutTemplate />{t.copy}</DropdownMenuItem>
              <DropdownMenuItem onClick={() => shelveDoc(box, doc.id)}><Archive />{t.shelve}</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => { binDoc(box, doc.id); if (doc.id === current) go('docs') }}><Trash2 />{t.bin}</DropdownMenuItem>
            </DropdownMenuContent></DropdownMenu>
            {flat ? null : <button type="button" aria-label={`${t.inside}: ${doc.title || t.untitled}`} onClick={() => add(doc.id)}><Plus aria-hidden="true" /></button>}
          </span>
        </div>
        {shown && kids.length ? <ul>{kids.map((one) => line(one, deep + 1))}</ul> : null}
      </li>
    )
  }
  return (
    <nav className="ws-tree" aria-label={t.pages} onKeyDown={keys}>
      <a className="ws-tree-all" href={to('docs')} aria-current={current ? undefined : 'page'}><FileText aria-hidden="true" />{t.all}</a>
      {stars.length ? <section><h2>{t.starred}</h2><ul>{stars.map((one) => line(one, 0, true))}</ul></section> : null}
      <section><h2>{t.pages}<button type="button" aria-label={t.add} onClick={() => add(null)}><Plus aria-hidden="true" /></button></h2>
        <ul data-tail={tops.at(-1)?.id} data-taking={taken ? '' : undefined} onPointerDown={onPointerDown}>{tops.map((one) => line(one, 0))}</ul>
      </section>
      <footer><a href={to('docs', 'bin')} aria-current={current === 'bin' ? 'page' : undefined}><Trash2 aria-hidden="true" />{t.thrown}</a></footer>
      {held && taken ? createPortal(<div className="ws-taken" style={{ insetInlineStart: taken.x, insetBlockStart: taken.y }} data-no={!aim || undefined}><Glyph icon={held.icon} size={16} />{held.title || t.untitled}</div>, document.body) : null}
    </nav>
  )
}
