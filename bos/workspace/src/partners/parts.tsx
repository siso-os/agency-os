// origin: siso build. What the pages of the partners draw the same way: a level as a shield, a quiet word with its mark, a bar, and the words for a day and a month.
import { dateFormat, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import type { CSSProperties, ReactNode } from 'react'
import { Level } from '../base/art.tsx'
import { TONE } from '../base/glyph.tsx'
import type { PartnerLevel, Tone } from '../base/model.ts'
import type { ShareStatus } from '../trade/sent.ts'
import { nearOf, type LevelProgress, type PartnerRow } from './engine.ts'
import type { T } from './words.ts'

const METAL = ['bronze', 'silver', 'gold', 'sovereign'] as const
/** The level as a shield that gets richer, and how near the next one is as the ring round it. */
export function Shield({ levels, level, progress, size = 44 }: { levels: PartnerLevel[]; level?: PartnerLevel; progress?: LevelProgress; size?: number }) {
  const at = levels.findIndex((one) => one.id === level?.id); if (at < 0) return null
  return <Level n={at + 1} size={size} data-band={METAL[Math.min(METAL.length - 1, at)]} {...(progress ? { progress: nearOf(progress) } : {})} />
}
export function Word({ tone, children }: { tone: Tone; children: ReactNode }) { return <span className="ws-pr-word" style={TONE[tone]}>{children}</span> }
export function Bar({ part, tone = 'action' }: { part: number; tone?: Tone }) { return <i className="ws-pr-bar" aria-hidden="true" style={TONE[tone]}><i style={{ inlineSize: `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%` } as CSSProperties} /></i> }

const locale = () => intlLocale(getLocale())
export const monthSays = (month: string) => dateFormat(locale(), { month: 'long' }).format(new Date(`${month}-15T12:00`))
export const daySays = (key: string) => dateFormat(locale(), { day: 'numeric', month: 'long' }).format(new Date(`${key.slice(0, 10)}T12:00`))

export const STATE: Record<PartnerRow['state'], Tone> = { asked: 'action', active: 'ok', paused: 'neutral', ended: 'neutral' }
export const LINE: Record<ShareStatus, Tone> = { waiting_payment: 'neutral', blind: 'warn', holding: 'neutral', disputed: 'warn', taken_back: 'neutral', due: 'action', asked: 'info', paid: 'ok' }
export const lineSays = (t: T, is: ShareStatus) => t[`s${is[0]!.toUpperCase()}${is.slice(1)}` as `s${Capitalize<ShareStatus>}`]
