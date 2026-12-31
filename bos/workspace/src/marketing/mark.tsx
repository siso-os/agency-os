// origin: siso build. A network by its first letter in its own soft colour: no firm's logo is drawn here.
import { TONE } from '../base/glyph.tsx'
import type { Net, Tone } from '../base/model.ts'
import { SPEC } from './post.ts'

export const TINT: Record<Net, Tone> = { facebook: 'info', instagram: 'action', tiktok: 'warn', google: 'ok', youtube: 'crit', x: 'neutral', other: 'neutral' }
export function Mark({ net }: { net: Net }) { return <i className="ws-mk-mark" style={TONE[TINT[net]]} title={SPEC[net].name} aria-hidden="true">{SPEC[net].short.slice(0, net === 'tiktok' ? 2 : 1)}</i> }
