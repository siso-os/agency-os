// uihub: siso:status-badge
// Rebuilt on the kit's tokens (--sys roles, tokens/default.css) from the source app's copy,
// (PROVENANCE.md names it).
// The Operator's one status badge ladder (operator ui/StatusBadge), rebuilt on the source app's tone tokens: one shape, a
// leading dot, the rung picks the colour. The dot pulses only on `live` (work happening now), never under reduced motion.
import type { ReactNode } from 'react'
import { Live } from '../touch/index.ts'
import './status-badge.css'

/** The badge ladder: ok (done), live (work happening now: the only one that pulses), next, warn, info, crit, quiet. */
export type Tone = 'ok' | 'live' | 'next' | 'warn' | 'info' | 'crit' | 'quiet'

export function StatusBadge({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={['sb', className].filter(Boolean).join(' ')} data-tone={tone}>
      <span className="sb-dot" aria-hidden="true" />
      {/* One state becomes another in its place, so whoever looks at it sees that it did. */}
      {typeof children === 'string' ? <Live>{children}</Live> : children}
    </span>
  )
}
