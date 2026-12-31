// origin: siso build. Read-only progress, also shown outside the table editor.
import type { Tone } from '../base/model.ts'
export function Bar({ value, tone }: { value: number; tone?: Tone }) { const part = Math.max(0, Math.min(100, value)); return <span className="ws-bar" data-tone={tone ?? (part >= 100 ? 'ok' : undefined)}><i style={{ inlineSize: `${part}%` }} /></span> }
