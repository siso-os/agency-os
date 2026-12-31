// origin: HEY's Screener. What stands under a conversation when somebody writes for the first time, and instead of the answer once they were put away.
import { CircleSlash } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useMemo } from 'react'
import { useAll, useBox } from '../base/box.ts'
import type { Person, Thread, Turn } from '../base/model.ts'
import { when, words } from '../base/words.ts'
import { contactIndex } from '../customers/who.ts'
import { firstTime } from './unwanted.ts'

export const useAwayWords = words(
  { first: 'First time they write', no: 'Not for us', away: 'Not for us', by: 'Put away by {name}, {when}. New messages stay quiet.', back: 'Let them back' },
  { first: 'Lần đầu nhắn cho mình', no: 'Không phải khách', away: 'Không phải khách', by: '{name} đã cất đi, {when}. Tin mới sẽ không báo.', back: 'Đưa lại vào khách' },
)
/** Nobody we know, and nobody answered yet: an answer is a yes, so only the no needs a button. */
export function FirstTime({ thread, turns, onAway }: { thread: Thread; turns: readonly Turn[]; onAway: () => void }) {
  const box = useBox(), t = useAwayWords(), rows = useAll('row'), at = thread.who.phone || thread.who.handle, first = firstTime(thread, turns)
  // The number of somebody we know writes by another name: that is no stranger.
  const known = useMemo(() => first && !!at && contactIndex(box).lookup(at).length > 0, [box, rows, first, at])
  return first && !known ? <p className="ws-first-time"><span>{t.first}</span><button type="button" className="ws-quiet" aria-keyshortcuts="!" onClick={onAway}><CircleSlash aria-hidden="true" />{t.no}</button></p> : null
}
export function SentAway({ thread, by, onBack }: { thread: Thread; by?: Person | undefined; onBack: () => void }) {
  const t = useAwayWords()
  return <div className="ws-sent-away"><p><b>{t.away}</b><span>{t.by.replace('{name}', by?.name ?? '…').replace('{when}', when(thread.unwanted!.at))}</span></p><Button variant="outline" size="sm" onClick={onBack}>{t.back}</Button></div>
}
