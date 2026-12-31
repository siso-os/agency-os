// origin: siso build. Find in a page, and put something else there: one place or all of them. Undo takes it back like any writing.
import { useMemo, useState, type KeyboardEvent, type RefObject } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { words } from '../base/words.ts'
import type { PageEditor } from './blocks.tsx'
import { spots, swapped, type Spot } from './swap.ts'
import { useLit } from './use-find.ts'
import type { Block } from './write.ts'

const useT = words(
  { find: 'Find in this page', put: 'Replace with', one: 'Replace', all: 'Replace all', next: 'Next', before: 'Before', shut: 'Close', caps: 'Capitals count' },
  { find: 'Tìm trong trang', put: 'Thay bằng', one: 'Thay', all: 'Thay tất cả', next: 'Tiếp', before: 'Trước', shut: 'Đóng', caps: 'Phân biệt hoa thường' },
)
export function Find({ body, root, editor, off, onClose }: { body: unknown[]; root: RefObject<HTMLDivElement | null>; editor: PageEditor | null; off: boolean; onClose: () => void }) {
  const t = useT(), [asked, setAsked] = useState(''), [put, setPut] = useState(''), [caps, setCaps] = useState(false), [at, setAt] = useState(0)
  const all = useMemo(() => spots(body, asked, caps), [body, asked, caps]), now = all.length ? ((at % all.length) + all.length) % all.length : 0, free = all.filter((one) => !one.fixed)
  useLit(root, all, now)
  const swap = (some: Spot[]) => {
    if (!editor || !some.length) return
    const was = editor.document as unknown as Block[], next = swapped(was, some, put)
    editor.transact(() => { next.forEach((one, n) => { if (one !== was[n]) editor.updateBlock(one.id, one as never) }) })
  }
  const keys = (event: KeyboardEvent) => { if (event.nativeEvent.isComposing) return; if (event.key === 'Escape') { event.preventDefault(); onClose() } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) { event.preventDefault(); if (event.target.name === 'put') swap(all[now] ? [all[now]] : []); else setAt(now + (event.shiftKey ? -1 : 1)) } }
  return (
    <div className="ws-look-for" role="search" onKeyDown={keys}>
      <div><input autoFocus value={asked} placeholder={t.find} aria-label={t.find} onChange={(event) => { setAsked(event.target.value); setAt(0) }} /><output>{asked ? (all.length ? `${now + 1} / ${all.length}` : '0') : ''}</output>
        <button type="button" aria-pressed={caps} aria-label={t.caps} title={t.caps} onClick={() => setCaps(!caps)}>Aa</button><button type="button" aria-label={t.before} onClick={() => setAt(now - 1)}><ChevronUp aria-hidden="true" /></button><button type="button" aria-label={t.next} onClick={() => setAt(now + 1)}><ChevronDown aria-hidden="true" /></button><button type="button" aria-label={t.shut} onClick={onClose}><X aria-hidden="true" /></button></div>
      {off ? null : <div><input name="put" value={put} placeholder={t.put} aria-label={t.put} onChange={(event) => setPut(event.target.value)} /><button type="button" disabled={!all[now] || all[now].fixed} onClick={() => swap([all[now]!])}>{t.one}</button><button type="button" disabled={!free.length} onClick={() => swap(free)}>{t.all}</button></div>}
    </div>
  )
}
