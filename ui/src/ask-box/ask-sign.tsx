// uihub: siso:ask-box
// One folded note on every Ask control. A live answer and the mic can move it, never an idle timer.
import type { RefObject } from 'react'
import { useAskSign } from './use-ask-sign.ts'
import './ask-sign.css'

interface Props {
  size?: number
  className?: string
  reply?: string
  writing?: string
  content?: RefObject<HTMLElement | null>
  level?: () => number
}

export function AskSign({ size = 22, className, reply, writing, content, level }: Props) {
  const sign = useAskSign(writing, content, level)
  return <svg ref={sign} className={className} data-ask="note" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 18H5a2.5 2.5 0 0 1-2.5-2.5v-9A3.5 3.5 0 0 1 6 3h9.5l6 6v6a3 3 0 0 1-3 3H12l-6 3.5zM15.5 3v4a2 2 0 0 0 2 2h4" />
    <path key={reply} data-eyes="" data-blink={reply ? '' : undefined} d={level ? 'M8.5 8v1.5m5-1.5v1.5' : 'M9 10v2m5-2v2'} strokeWidth="2.3" />
    {level && <g data-voice="" strokeWidth="1.3"><path d="M6.5 14h10" /><path d="M8.5 13v2m6-2v2" /><path d="M11.5 11.5v5" /></g>}
  </svg>
}
