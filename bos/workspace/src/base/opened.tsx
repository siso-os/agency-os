// origin: siso build. A thing opened from a list is the whole page, with the way back on top. The list stays under it as it was left: how far it was
// scrolled, what was looked for, what was ticked. What is only done to a thing, and has no address of its own, opens at the side (Drawer).
import { useContext, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft } from 'lucide-react'
import { RefusalRegion } from '@siso-blocks/bos/desk'
import { BarContext } from './bar.ts'
import { Head } from './parts.tsx'
import { InOpened, useStanding } from './use-opened.ts'
import { words } from './words.ts'
import './opened.css'

const useT = words({ back: 'Back' }, { back: 'Quay lại' })
export interface OpenedProps { open: boolean; onClose: () => void; title: string; description?: ReactNode; /** Beside the title in the bar. */ aside?: ReactNode; /** For a list or a sheet that needs the width. */ wide?: boolean; children: ReactNode }
export function Opened({ open, onClose, title, description, aside, wide, children }: OpenedProps) {
  const t = useT(), bar = useContext(BarContext), [host, setHost] = useState<HTMLElement | null>(null), page = useRef<HTMLElement>(null), stands = open && !!host; useStanding(stands)
  // Escape goes back, unless something on the page itself is open, or somebody is writing.
  const away = (event: React.KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented && !(event.target as HTMLElement).matches('input, textarea, select, [contenteditable="true"]') && !document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) onClose() }
  // The way back stands above the name, wherever the name is: in the frame's bar, or on the page itself.
  const back = <button type="button" className="ws-opened-back" onClick={onClose}><ChevronLeft aria-hidden="true" />{t.back}</button>
  return <><span hidden ref={(at) => { if (at && !host) setHost(at.closest<HTMLElement>('.ws-main') ?? at.parentElement) }} />{stands ? createPortal(
    <InOpened value={true}>
      <section ref={(at) => { if (at && at !== page.current) { page.current = at; at.focus({ preventScroll: true }) } }} className="ws-opened" tabIndex={-1} aria-label={title} data-wide={wide || undefined} onKeyDown={away}>
        {bar ? null : back}<Head title={title} line={description}>{aside}</Head>
        <div className="ws-opened-col">
          {bar && !bar.back ? back : null}
          <div className="ws-opened-in dw-body"><RefusalRegion>{children}</RefusalRegion></div>
        </div>
      </section>
    </InOpened>, host!) : null}</>
}
