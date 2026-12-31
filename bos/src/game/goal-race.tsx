// uihub: siso:bos-goal-race
// One goal the whole team pulls at: how far it is, where an even pace would stand today, what each day left has to bring and
// where this speed ends up. Behind is said as a place to be, not as a failing.
import { currencyDigits, formatNumber, formatMoney } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Face, Mark } from '../art/index.ts'
import type { Race } from './engine.ts'
import './game.css'

export interface GoalRaceProps extends BosCommon {
  title: string
  have: number
  goal: number
  /** From `race(have, goal, from, to, today, workDays)`. */
  race: Race
  /** The numbers are money, in minor units of the business's currency. */
  money?: boolean
  /** Who brought it in, largest first: their faces stand on the track. */
  by?: { id: string; name: string; src?: string; share: number }[]
}

export function GoalRace({ title, have, goal, race, money, by = [], status, why, onRetry, className }: GoalRaceProps) {
  const t = useBosT(), round = (v: number) => (money ? Math.round(v) : Math.abs(v) < 10 && v % 1 ? Math.round(v * 10) / 10 : Math.round(v))
  const say = (v: number) => (money ? formatMoney(round(v)) : formatNumber(round(v))), reached = have >= goal, digits = money ? 10 ** currencyDigits() : 1
  const small = Math.abs(race.ahead) < Math.max(digits, goal * .002)
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('race.label')} height={150}>{() => (
      <div className={['bos bos-race', className].filter(Boolean).join(' ')} data-reached={reached || undefined}>
        <div className="bos-race-head"><Trunc lines={2}>{title}</Trunc><span className="bos-game-note">{reached ? t('race.reached') : race.daysLeft ? t('race.days', { count: race.daysLeft }) : t('race.over')}</span></div>
        <p className="bos-race-sum"><b>{say(have)}</b> <span>{t('race.of', { goal: say(goal) })}</span></p>
        <div className="bos-race-track" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(have, goal)} aria-valuetext={`${say(have)} ${t('race.of', { goal: say(goal) })}`}>
          <span className="bos-race-fill" style={{ inlineSize: `${Math.min(100, Math.max(1.5, race.share * 100))}%` }}>
            {by.length ? <span className="bos-race-faces" aria-hidden="true">{by.slice(0, 4).map((p) => <Face key={p.id} name={p.name} src={p.src} size={24} />)}</span> : null}
          </span>
          {reached ? null : <span className="bos-race-pace" style={{ insetInlineStart: `${Math.min(99, race.pace * 100)}%` }} title={t('race.pace')} />}
          <span className="bos-race-flag" aria-hidden="true"><Mark glyph={reached ? 'trophy' : 'flag'} size={17} /></span>
        </div>
        <ul className="bos-race-facts">
          {reached || small ? null : <li data-tone={race.ahead > 0 ? 'ok' : undefined}>{race.ahead > 0 ? t('race.ahead', { amount: say(race.ahead) }) : t('race.behind', { amount: say(goal * race.pace) })}</li>}
          {race.perDay ? <li>{t('race.perDay', { amount: say(money ? race.perDay : Math.ceil(race.perDay)) })}</li> : null}
          {race.landing && !reached ? <li>{t('race.landing', { amount: say(race.landing) })}</li> : null}
        </ul>
      </div>
    )}</BosFrame>
  )
}
