// origin: siso build. A network by its own logo, on white. One we have none of keeps its first letter in a soft colour.
import { FirmLogo } from '../base/firm.tsx'
import { TONE } from '../base/glyph.tsx'
import type { Net, Tone } from '../base/model.ts'
import { SPEC } from './post.ts'

export const TINT: Record<Net, Tone> = { facebook: 'info', instagram: 'action', tiktok: 'warn', google: 'ok', youtube: 'crit', x: 'neutral', other: 'neutral' }
export function Mark({ net }: { net: Net }) { return <i className="ws-mk-mark" style={TONE[TINT[net]]} title={SPEC[net].name} aria-hidden="true"><FirmLogo name={net === 'google' ? 'Google' : SPEC[net].name} else={SPEC[net].short.slice(0, 1)} /></i> }
