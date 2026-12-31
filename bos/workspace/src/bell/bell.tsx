// origin: siso build. The bell: how many things need this person, the same number the first page and My day say. A dot is news without a question in it;
// a dash is that nobody knows. What is behind it (`panel.tsx`) comes when it is pressed.
import { Suspense } from 'react'
import { Bell } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { noticeUnread } from '../base/model.ts'
import { SkeletonText } from '@siso-blocks/bos/ui'
import { useAll, useMe } from '../base/box.ts'
import { late } from '../base/late.ts'
import { Pop } from '../base/pop.tsx'
import { useQuietSince } from '../base/reading.ts'
import { words } from '../base/words.ts'
import { isWhole, type Needs } from '../needs.ts'
import { HUNG, useSwing } from './swing.ts'

const Panel = late(() => import('./panel.tsx'))
const useT = words({ bell: 'What needs you, and news', needs: '{n} need you', not: 'not everything could be read', news: 'news' }, { bell: 'Việc cần bạn và tin mới', needs: '{n} việc cần bạn', not: 'chưa đọc được hết', news: 'có tin mới' })
/** What stands on it. Read in part, a number is "at least": 5+. */
export const bellSays = (many: number, whole: boolean, coming = false): string => (whole || coming ? (many ? String(many) : '') : many ? `${many}+` : '–')
export function News({ needs }: { needs: Needs }) {
  const t = useT(), me = useMe(), since = useQuietSince(), notes = useAll('notice'), now = useNow(60_000, notes.some(one => !!one.remindAt)), fresh = notes.some(one => one.to === me.id && noticeUnread(one, now)), many = needs.yours.length, whole = isWhole(needs, since), coming = needs.is === 'coming' && !needs.unread.length && since === null, says = bellSays(many, whole, coming)
  const label = [t.bell, many ? t.needs.replace('{n}', String(many)) : '', whole || coming ? '' : t.not, fresh ? t.news : ''].filter(Boolean).join(', ')
  const bell = useSwing(needs.yours, coming)
  return <Pop quietFocus label={t.bell} align="end" className="ws-news" trigger={<button type="button" className="ws-bell" data-coming={coming || undefined} aria-label={label}><Bell ref={bell} aria-hidden="true" style={HUNG} />{says ? <i data-unread={whole || coming ? undefined : ''}>{says}</i> : fresh ? <i data-dot="" /> : null}</button>}>{(close) => <Suspense fallback={<SkeletonText lines={4} />}><Panel needs={needs} onClose={close} /></Suspense>}</Pop>
}
