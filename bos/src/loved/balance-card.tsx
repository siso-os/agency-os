// uihub: siso:bos-balance-card
// Where the money is: each till, bank or wallet a coloured ribbon, one of them pulled forward as the large figure. Press a
// ribbon and it comes to the front. One key covers every amount for a screen that others can see.
import { useState, type ReactNode } from 'react'
import { Eye, EyeOff, Wallet } from 'lucide-react'
import { Button, formatMoney } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './loved.css'

export interface BalanceAccount { id: string; name: string; amount: number | null; /** "Ends in 4821", "Counted at 18:00". */ note?: string; icon?: ReactNode; tone?: 'action' | 'info' | 'ok' | 'warn' | 'money' }
export interface BalanceCardProps extends BosCommon {
  accounts: BalanceAccount[]
  /** All of them together; added up when left out. */
  total?: number
  label?: string
  /** One line under the figure: what moved today. */
  moved?: { by: number; text: string }
  /** The first is the main one. */
  actions?: { id: string; label: string; icon?: ReactNode; onPick: () => void }[]
  format?: (amount: number) => string
  /** Amounts covered from the start. */
  covered?: boolean
  onCover?: (covered: boolean) => void
  onOpen?: (account: BalanceAccount) => void
}
const TONES = ['action', 'info', 'ok', 'warn'] as const

export function BalanceCard({ accounts, total, label, moved, actions = [], format = formatMoney, covered = false, onCover, onOpen, status, why, onRetry, readOnly, className }: BalanceCardProps) {
  const t = useBosT(), [front, setFront] = useState<string | null>(null), [hidden, setHidden] = useState(covered)
  const { shown, total: count, step, showMore, hasMore } = useWindow(accounts, 6)
  const one = accounts.find((a) => a.id === front), sum = total ?? accounts.reduce((all, a) => all + (a.amount ?? 0), 0)
  const amount = (value: number | null) => (hidden ? '• • • • •' : value === null ? '–' : format(value)), cover = () => { setHidden(!hidden); onCover?.(!hidden) }
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('bal.label')} height={320}>{() => (
      <section className={['bos bos-bal', className].filter(Boolean).join(' ')} aria-label={label ?? t('bal.label')}>
        <div className="bos-bal-main" data-tone={one ? one.tone ?? TONES[accounts.indexOf(one) % TONES.length] : undefined}>
          <span className="bos-bal-top"><Trunc>{one ? one.name : label ?? t('bal.all')}</Trunc><button type="button" aria-pressed={hidden} aria-label={hidden ? t('bal.show') : t('bal.cover')} onClick={cover}>{hidden ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></span>
          <b className="bos-bal-figure" data-under={!hidden && (one ? one.amount ?? 0 : sum) < 0 ? '' : undefined}>{amount(one ? one.amount : sum)}</b>
          {one ? <span className="bos-bal-note">{one.note ?? ''}</span> : moved ? <span className="bos-bal-note" data-tone={hidden ? undefined : moved.by < 0 ? 'crit' : moved.by > 0 ? 'ok' : undefined}>{hidden ? null : <strong>{moved.by > 0 ? '+' : ''}{format(moved.by)}</strong>} {moved.text}</span> : null}
          {actions.length && !readOnly ? <div className="bos-bal-acts">{actions.slice(0, 4).map((act, i) => i < 2 ? <Button key={act.id} size="sm" variant={i ? 'outline' : 'default'} onClick={act.onPick}>{act.icon}{act.label}</Button> : <Button key={act.id} size="icon-sm" variant="outline" aria-label={act.label} title={act.label} onClick={act.onPick}>{act.icon ?? act.label}</Button>)}</div> : null}
        </div>
        {shown.length ? <ul className="bos-bal-list">{shown.map((a) => (
          <li key={a.id}><button type="button" data-tone={a.tone ?? TONES[accounts.indexOf(a) % TONES.length]} aria-pressed={front === a.id} onClick={() => setFront(front === a.id ? null : a.id)} onDoubleClick={onOpen ? () => onOpen(a) : undefined}>
            <span className="bos-bal-icon" aria-hidden="true">{a.icon ?? <Wallet />}</span><span className="bos-bal-name"><Trunc>{a.name}</Trunc>{a.note ? <Trunc className="bos-bal-small">{a.note}</Trunc> : null}</span><span className="bos-bal-amount tabular-nums" data-under={!hidden && (a.amount ?? 0) < 0 ? '' : undefined}>{amount(a.amount)}</span>
          </button></li>
        ))}</ul> : null}
        {hasMore ? <MoreRow shown={shown.length} total={count} step={step} onMore={showMore} /> : null}
      </section>
    )}</BosFrame>
  )
}
