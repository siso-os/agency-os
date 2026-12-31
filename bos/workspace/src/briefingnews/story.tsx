// origin: own build. One story: its headline opens the original, then the feed's own few words, whose it is and when.
import { Check, Circle } from 'lucide-react'
import { words } from '../base/words.ts'
import type { NewsStory } from './kinds.ts'
import { safeHref } from './read.ts'
import { ago } from './when.ts'
import './briefingnews.css'

export const useStoryT = words({ sample: 'Sample', opens: 'opens the original', read: 'Mark as read', unread: 'Mark as not read' }, { sample: 'Tin mẫu', opens: 'mở bài gốc', read: 'Đánh dấu đã đọc', unread: 'Đánh dấu chưa đọc' })
export function Story({ one, now, read, onRead, small }: { one: NewsStory; now: number; read: boolean; onRead?: (is: boolean) => void; small?: boolean }) {
  const t = useStoryT(), href = one.sample ? undefined : safeHref(one.href)
  return <li className="ws-nw-story" data-read={read || undefined}>
    <div>
      {href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" title={t.opens} onClick={() => onRead?.(true)} onAuxClick={(event) => { if (event.button === 1) onRead?.(true) }}>{one.head}</a> : <b>{one.head}</b>}
      {one.text && !small ? <p>{one.text}</p> : null}
      <small><span>{one.from}</span>{one.at ? <time dateTime={new Date(one.at).toISOString()}>{ago(one.at, now)}</time> : null}{one.sample ? <em>{t.sample}</em> : null}</small>
    </div>
    {onRead && !small ? <button type="button" aria-pressed={read} aria-label={`${read ? t.unread : t.read}: ${one.head}`} title={read ? t.unread : t.read} onClick={() => onRead(!read)}>{read ? <Check aria-hidden="true" /> : <Circle aria-hidden="true" />}</button> : null}
  </li>
}
