// origin: own build. The question mark: how this page is done, in words and, where one is made, a short film.
import { CircleHelp } from 'lucide-react'
import { words } from '../base/words.ts'
import { openLearn } from './state.ts'

const useT = words({ howTo: 'How to do this' }, { howTo: 'Cách làm việc này' })

/** In the top bar on a desk; on a phone at the end of Home's greeting, where that bar is full, and with the other tools of every page. */
export function HowTo({ className = 'ws-bell' }: { className?: string }) {
  const t = useT()
  return <button type="button" className={className} aria-label={t.howTo} title={t.howTo} onClick={() => openLearn('page')}><CircleHelp aria-hidden="true" /></button>
}
