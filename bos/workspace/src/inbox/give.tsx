// origin: siso build. A customer goes to somebody else, with what they have to know: found in the talk, put right by whoever hands over, read by whoever
// takes it. It stays in the talk as a note between us.
import { useId, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { useAll, useBox, usePeople } from '../base/box.ts'
import type { Brief, Thread } from '../base/model.ts'
import { words } from '../base/words.ts'
import { HandTo } from '../people/hand.tsx'
import { briefOf } from './brief.ts'
import { give } from './threads.ts'
import './give.css'

const PARTS = ['said', 'wants', 'promised'] as const
const useT = words(
  { said: 'Last said', wants: 'They want', promised: 'We promised', none_said: 'Nothing said yet', none_wants: 'Not known', none_promised: 'Nothing found. Did we?', to: 'Handed to' },
  { said: 'Lời gần nhất', wants: 'Khách muốn', promised: 'Mình đã hứa', none_said: 'Chưa có gì', none_wants: 'Chưa rõ', none_promised: 'Không thấy. Mình có hứa gì không?', to: 'Giao cho' },
)
export function GiveTo({ label, thread, onDone }: { label: string; thread: Thread; onDone: () => void }) {
  const box = useBox(), t = useT(), id = useId(), talked = useAll('turn').some((one) => one.thread === thread.id && one.way !== 'note'), [brief, setBrief] = useState<Omit<Brief, 'to'>>(() => briefOf(box, thread))
  const along = talked ? PARTS.map((part) => <label key={part} className="ws-along" htmlFor={`${id}${part}`}>{t[part]}<textarea id={`${id}${part}`} rows={1} maxLength={400} className="ws-box" placeholder={t[`none_${part}`]} value={brief[part] ?? ''} onChange={(event) => setBrief({ ...brief, [part]: event.target.value })} /></label>) : undefined
  return <HandTo label={label} chosen={thread.whose} along={along} onGive={(to) => { give(box, thread, to === thread.whose ? undefined : to, box.me, thread.who.name, { said: brief.said?.trim(), wants: brief.wants?.trim(), promised: brief.promised?.trim() }); onDone() }} />
}
export function BriefOf({ brief }: { brief: Brief }) {
  const t = useT(), to = usePeople().get(brief.to)
  return <div className="ws-brief"><p><ArrowRight aria-hidden="true" />{t.to} <b>{to?.name}</b></p><dl>{PARTS.map((part) => (brief[part] ? <div key={part}><dt>{t[part]}</dt><dd>{brief[part]}</dd></div> : null))}</dl></div>
}
