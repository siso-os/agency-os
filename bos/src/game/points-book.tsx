// uihub: siso:bos-points-book
// Where every point came from. Each piece of work has its line, and one that gave less than it might says why: the day's
// limit, counted already, taken back. It is what makes a board worth believing.
import { formatNumber, getLocale, intlLocale } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import type { GameLine, GamePlan } from './engine.ts'
import './game.css'

export interface PointsBookProps extends BosCommon {
  /** One person's lines, from `linesOf(ledger(...), who)`. Drawn newest first. */
  lines: GameLine[]
  plan: Pick<GamePlan, 'rules' | 'quests' | 'zone'>
  /** Lines shown before "show more" (default 25). */
  rows?: number
}

export function PointsBook({ lines, plan, rows = 25, status, why, onRetry, className }: PointsBookProps) {
  const t = useBosT(), { shown, total, step, showMore, hasMore } = useWindow([...lines].reverse(), rows)
  const when = new Intl.DateTimeFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: plan.zone })
  const what = (l: GameLine) => (l.quest ? t('book.quest', { name: plan.quests.find((q) => q.id === l.quest)?.name ?? l.quest }) : l.why === 'undo' ? t('book.undo') : l.note ?? plan.rules.find((r) => r.id === l.rule)?.name ?? l.rule)
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('book.label')} height={280}>{() => (
      <div className={['bos bos-book', className].filter(Boolean).join(' ')}>
        <table className="bos-table"><caption className="sr-only">{t('book.caption')}</caption>
          <thead><tr><th scope="col">{t('book.what')}</th><th scope="col">{t('book.when')}</th><th scope="col" data-num="">{t('book.points')}</th></tr></thead>
          <tbody>{shown.map((l, i) => <tr key={`${l.id}:${i}`} data-quest={l.quest ? '' : undefined}>
            <th scope="row"><Trunc lines={2}>{what(l)}</Trunc>{l.why && l.why !== 'undo' ? <small>{l.why === 'cap' ? t('book.cap', { asked: formatNumber(l.asked), given: formatNumber(l.given) }) : t(`book.${l.why}`)}</small> : null}</th>
            <td>{when.format(new Date(l.at))}</td>
            <td data-num="" data-zero={!l.given || undefined}>{l.given ? `+${formatNumber(l.given)}` : '0'}</td>
          </tr>)}</tbody>
          <tfoot><tr><th scope="row" colSpan={2}>{t('book.total')}</th><td data-num="">{formatNumber(lines.reduce((n, l) => n + l.given, 0))}</td></tr></tfoot>
        </table>
        {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
      </div>
    )}</BosFrame>
  )
}
