// uihub: chat-catch-button
import { Suspense, useState } from 'react'
import { useAll, useBox } from '../base/box.ts'
import { late } from '../base/late.ts'
import { words } from '../base/words.ts'
import { insideOf, isQuiet, unreadIn } from './room-read.ts'

const Dialog = late(() => import('./catch-up.tsx'), 'large')
const useT = words({ title:'Catch up' }, { title:'Xem tin chưa đọc' })
export function CatchButton({home = false}: {home?: boolean}) {
  const [open, set] = useState(false), box = useBox(), t = useT()
  useAll('message')
  useAll('notice')
  const n = useAll('room').filter(r => !isQuiet(r,box.me) && insideOf(box,r).includes(box.me) && unreadIn(box,r)).length
  if (!open && n <= Number(home)) return null
  return <>
    {n > Number(home) && <button type="button" className="ws-quiet ws-catch-open" aria-haspopup="dialog" onClick={() => set(true)}>{t.title}<span>{n}</span></button>}
    {open && <Suspense fallback={<span role="status" className="sr-only">{t.title}</span>}><Dialog close={() => set(false)}/></Suspense>}
  </>
}
