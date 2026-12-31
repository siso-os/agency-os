// origin: siso build. All that needs this person after the first of it (`first.tsx`), as a ledger of who asks: one face and, beside it, all they wait for, what
// presses most on top; the same question from several as one heap with one yes; the rest in one calm line. What an agent has in hand is told and counted apart.
import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { pushedRows, useNow, type Pushes } from '@siso-blocks/bos'
import { goingOf } from '../answering.ts'
import { useBox } from '../base/box.ts'
import { Folds } from '../base/folds.tsx'
import { usePhone } from '../base/turn.ts'
import { words } from '../base/words.ts'
import { askKeys, moved, queue, useAnswer } from './answer.ts'
import { AtWork, HeapOf, Rest } from './heap.tsx'
import { again, fitted, heapsOf, mayPress, wholeOf, type Heap } from './heaps.ts'
import { HAND, useMoved, useStill } from './still.ts'
import './first.css'

export { AtWork } from './heap.tsx'
export { NeedRow } from './row.tsx'
const useT = words({ title: 'After that', fewer: 'Show fewer' }, { title: 'Tiếp theo', fewer: 'Thu gọn' })
export function Asks() {
  const t = useT(), box = useBox(), id = useId(), needs = useStill(), { stands, agents, held, over } = needs, phone = usePhone(), room = phone ? 3 : 8, now = useNow(60_000), onSay = useAnswer(), [whole, setWhole] = useState(false), [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const { rest } = queue(box, needs), had = useRef<Heap[]>([]), heaps = useMemo(() => (held && had.current.length && had.current.reduce((n, h) => n + h.lines.length, 0) === rest.length ? again(box, had.current, rest) : heapsOf(box, rest, now)), [box, held, rest, now]), { shown, rest: folded } = whole ? wholeOf(heaps) : fitted(heaps, room, phone ? 2 : 3, open)
  had.current = heaps
  // A finger answers by pushing the row; what it may do is asked at that moment.
  const live = useRef<Pushes>(null!), by = new Map(rest.map((one) => [one.id, one])), waits = (one: string) => !over(one) && !goingOf(box).has(one)
  live.current = { can: (row, way) => { const one = by.get(row); return !!one && waits(row) && mayPress(box, one) && (way === 'on' || !!one.no) }, onGo: (row, way) => { const one = by.get(row); if (one) onSay(one, way === 'on' ? 'yes' : 'no') } }
  const list = useMoved(stands.map((one) => one.id).join('\n'), moved), pushed = useMemo(() => pushedRows(() => live.current), [])
  const both = useCallback((it: HTMLElement | null) => { list.current = it; const off = phone ? pushed(it) : undefined; return () => { list.current = null; off?.() } }, [list, phone, pushed])
  if (!rest.length && !agents.length) return null
  return (
    <>
      {rest.length ? <section className="ws-heaps" aria-labelledby={id} data-asks="" tabIndex={-1} onKeyDown={askKeys} ref={both} {...HAND}>
        <h2 id={id}>{t.title}</h2>
        <Folds ones={shown} of={(one) => one.heap.id}>{(one) => <HeapOf shown={one} open={!whole && open.has(one.heap.id)} now={now} onSay={onSay} waits={waits} over={over} onOpen={() => setOpen((had) => { const next = new Set(had); if (!next.delete(one.heap.id)) next.add(one.heap.id); return next })} />}</Folds>
        {folded.length ? <Rest rest={folded} onOpen={() => setWhole(true)} /> : whole && rest.length > room ? <button type="button" className="ws-heap-more" aria-expanded onClick={() => setWhole(false)}>{t.fewer}<ChevronDown aria-hidden="true" /></button> : null}
      </section> : null}
      <AtWork />
    </>
  )
}
