// origin: siso build. Three answers to an event: yes, maybe, no. On its page, in a day, and in the news.
import { useBox } from '../base/box.ts'
import type { Coming, Day } from '../base/model.ts'
import { words } from '../base/words.ts'
import { come } from './change.ts'
import './answer.css'

const useT = words(
  { coming: 'Are you coming?', yes: 'Yes', maybe: 'Maybe', no: 'No' },
  { coming: 'Bạn có đến không?', yes: 'Có', maybe: 'Có thể', no: 'Không' },
)
export function Answer({ day, big, onDone }: { day: Day; big?: boolean; onDone?: () => void }) {
  const box = useBox(), t = useT(), now = day.says?.[box.me]
  return <div className="ws-answer-day" data-big={big || undefined} role="group" aria-label={t.coming}>{(['yes', 'maybe', 'no'] as Coming[]).map((one) => <button key={one} type="button" data-is={one} aria-pressed={now === one} onClick={() => { come(box, day.id, one); onDone?.() }}>{t[one]}</button>)}</div>
}
