// origin: siso build. "I have read this", at the end of a page everybody should have read. When the page is asked about again, it counts
// from there: what somebody read last year is not what it says now.
import { BadgeCheck, Check, RotateCcw } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import type { Doc } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { when, words } from '../base/words.ts'
import { askToRead, hasRead, readers } from './pages.ts'

const useT = words(
  { read: 'I have read this', done: 'You read this', of: 'of', have: 'have read it', all: 'Everybody has read it', again: 'Ask again', changed: 'It has changed since', left: 'Still to come', asks: 'asks you to read' },
  { read: 'Tôi đã đọc', done: 'Bạn đã đọc', of: 'trên', have: 'người đã đọc', all: 'Mọi người đã đọc', again: 'Hỏi lại', changed: 'Trang đã đổi từ lúc đó', left: 'Còn thiếu', asks: 'mời bạn đọc' },
)
export function Read({ doc, may }: { doc: Doc; may: boolean }) {
  const box = useBox(), t = useT(), me = useMe(), all = readers(useAll('person'), doc), done = all.filter((one) => hasRead(doc, one.id)), left = all.filter((one) => !hasRead(doc, one.id)), mine = hasRead(doc, me.id), asked = all.some((one) => one.id === me.id), changed = doc.at > (doc.must ?? 0) + 60_000
  return (
    <section className="ws-read" data-waits={mine || !asked ? undefined : ''}>
      {mine ? <p><BadgeCheck aria-hidden="true" /><b>{t.done}</b><time>{when(doc.seen![me.id]!)}</time></p> : !asked ? null : <Button onClick={() => box.patch('doc', doc.id, { seen: { ...doc.seen, [me.id]: Date.now() } })}><Check aria-hidden="true" />{t.read}</Button>}
      <span title={left.length ? `${t.left}: ${left.map((one) => one.name).join(', ')}` : undefined}><Faces ids={done.map((one) => one.id)} size={26} most={6} />{left.length ? <span>{done.length} {t.of} {all.length} {t.have}</span> : t.all}</span>
      {may && (changed || !left.length) ? <button type="button" className="ws-quiet" title={changed ? t.changed : undefined} onClick={() => askToRead(box, doc, t.asks)}><RotateCcw aria-hidden="true" />{t.again}</button> : null}
    </section>
  )
}
