// uihub: siso:bos-aim-list
// Things to reach, each its own card: what it is in a line, how far as a ring at the end. Reached, its mark fills in.
import { Check } from 'lucide-react'
import { BosFrame, MoreRow, Trunc, formatPct, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Emblem, type EmblemTone, type GlyphName } from '../art/index.ts'
import './loved.css'

export interface Aim { id: string; name: string; note?: string; mark?: GlyphName; tone?: EmblemTone; have: number; need: number }
export interface AimListProps extends BosCommon {
  aims: Aim[]
  /** Nearest first, reached last. Off keeps your order. */
  sorted?: boolean
  onOpen?: (aim: Aim) => void
}
const far = (aim: Aim) => (aim.need > 0 ? Math.min(1, Math.max(0, aim.have / aim.need)) : 0)

export function AimList({ aims, sorted = false, onOpen, status, why, onRetry, readOnly, className }: AimListProps) {
  const t = useBosT(), order = sorted ? [...aims].sort((a, b) => (far(a) === 1 ? -1 : far(a)) > (far(b) === 1 ? -1 : far(b)) ? -1 : 1) : aims
  const { shown, total, step, showMore, hasMore } = useWindow(order, 12)
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('aim.label')} height={220}>{() => (
      <div className={['bos', className].filter(Boolean).join(' ')}>
        <ul className="bos-aims">{shown.map((aim) => {
          const at = far(aim), done = at === 1, C = 2 * Math.PI * 17
          const body = <>
            <Emblem shape="tile" mark={aim.mark ?? 'star'} tone={done ? 'ink' : aim.tone ?? 'silver'} size={44} />
            <span className="bos-aim-words"><Trunc className="bos-aim-name">{aim.name}</Trunc>{aim.note ? <Trunc lines={2} className="bos-aim-note">{aim.note}</Trunc> : null}</span>
            <span className="bos-aim-ring" data-done={done || undefined} role="img" aria-label={done ? t('aim.done') : formatPct(at, 0)}>
              <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" /><circle cx="20" cy="20" r="17" strokeDasharray={`${at * C} ${C}`} data-none={at === 0 || undefined} /></svg>
              {done ? <Check aria-hidden="true" /> : <b aria-hidden="true">{formatPct(at, 0)}</b>}
            </span>
          </>
          return <li key={aim.id} data-done={done || undefined}>{onOpen && !readOnly ? <button type="button" onClick={() => onOpen(aim)}>{body}</button> : <div>{body}</div>}</li>
        })}</ul>
        {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
      </div>
    )}</BosFrame>
  )
}
