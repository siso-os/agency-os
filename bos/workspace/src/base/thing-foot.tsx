// origin: siso build. What may be done to the thing that is open. Where the frame has a bar with room it stands up there beside the thing's name, as on
// every page; on a phone, in a frame without a bar and beside a question that waits for an answer, it stands at the end of what it finishes.
import { useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { BarContext } from './bar.ts'
import { InOpened } from './use-opened.ts'
import './thing-foot.css'

export function ThingFoot({ asks, note, className, children }: { /** A question stands open on the page: its buttons belong under it. */ asks?: boolean; /** Why the main one cannot be pressed yet. */ note?: ReactNode; className?: string; /** The buttons, the main one last. */ children: ReactNode }) {
  const bar = useContext(BarContext), opened = useContext(InOpened)
  if (asks || !opened || !bar?.does || bar.low) return <ActionFoot stick {...(note ? { note } : {})} {...(className ? { className } : {})}>{children}</ActionFoot>
  return <>{createPortal(<div className="ws-head-do ws-thing-do">{children}</div>, bar.does)}{note ? <p className="ws-thing-note">{note}</p> : null}</>
}
