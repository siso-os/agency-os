// uihub: siso:bos-staff-chip
// A person in a row: drawn portrait, name, role, and whether they are working now (a dot AND a word, never colour
// alone). Long Vietnamese names cut with … and show in full on hover.
import { portraitOf } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './people.css'

export type Presence = 'online' | 'away' | 'off'

export interface StaffChipProps extends BosCommon {
  /** Stable entity ID used to hash a deterministic avatar tint (falls back to `name`). */
  id?: string
  name: string
  /** Role in words: Thu ngân, Kho, Quản lý. */
  role?: string
  presence?: Presence
  /** Hide the presence word (the dot keeps a screen-reader label). */
  compact?: boolean
}

const AVATAR_TONES = ['action', 'ok', 'warn', 'info', 'neutral'] as const
export type AvatarTone = (typeof AVATAR_TONES)[number]

/** Deterministic avatar tint from a stable ID so the same person keeps their colour across reloads. */
export function avatarTone(id: string): AvatarTone {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return AVATAR_TONES[(h >>> 0) % AVATAR_TONES.length]!
}

const PRESENCE_KEY = { online: 'staff.online', away: 'staff.away', off: 'staff.off' } as const

export function StaffChip({ id, name, role, presence, compact, status, why, onRetry, className }: StaffChipProps) {
  const t = useBosT()
  return (
    <BosFrame inline status={status} why={why} onRetry={onRetry} label={t('staff.label')} width={160}>
      {() => {
        const presenceWord = presence ? t(PRESENCE_KEY[presence]) : ''
        const roleWord = role ?? t('staff.noRole')
        return (
          <span className={['bos bos-staff', className].filter(Boolean).join(' ')} title={t('staff.of', { name, role: roleWord, presence: presenceWord || '—' })}>
            <span className="bos-staff-avatar" data-tone={avatarTone(id ?? name)} aria-hidden="true"><img src={portraitOf(name)} alt="" /></span>
            <span className="bos-staff-text">
              <Trunc className="bos-staff-name">{name}</Trunc>
              <span className="bos-staff-role">
                <Trunc>{roleWord}</Trunc>
                {presence ? (
                  <span className="bos-staff-presence" data-presence={presence}>
                    <span className="bos-staff-dot" aria-hidden="true" />
                    <span className={compact ? 'sr-only' : undefined}>{presenceWord}</span>
                  </span>
                ) : null}
              </span>
            </span>
          </span>
        )
      }}
    </BosFrame>
  )
}
