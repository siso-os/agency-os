// origin: siso build. A guide at the foot of the page, leaving the real work visible.
import { Button } from '@siso-blocks/bos/ui'
import { ClaySpot } from '../base/art.tsx'
import { useTour } from './use.ts'
import { useT } from './say.ts'
import './tour.css'

/** The shell draws it on every page and says which one. A Home from before that still draws one of its own, without a word: that one shows nothing. */
export default function TourHere({ at, outlined = false }: { at?: string; outlined?: boolean }) { return at === undefined ? null : <Guide at={at} outlined={outlined} /> }

function Guide({ at, outlined }: { at: string; outlined: boolean }) {
  const tour = useTour(at, outlined), t = useT()
  if (!tour) return null
  const { card, id, index, count, title, body, clay, move } = tour
  return <aside ref={card} className="ws-tour" data-place={id} aria-label={t.start} onKeyDown={event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      event.stopPropagation()
      move(event.key === 'ArrowRight' ? 'next' : 'back')
    }
  }}>
    <ClaySpot name={clay} size={68} />
    <div aria-live="polite" aria-atomic="true">
      <strong>{title}</strong> <small>{index + 1} / {count}</small>
      <p>{body}</p>
    </div>
    <footer>
      {index + 1 < count ? <Button variant="ghost" onClick={() => move('skip')}>{t.skip}</Button> : null}
      <Button variant="outline" disabled={!index} onClick={() => move('back')}>{t.back}</Button>
      <Button onClick={() => move('next')}>{index + 1 === count ? t.done : t.next}</Button>
    </footer>
  </aside>
}
