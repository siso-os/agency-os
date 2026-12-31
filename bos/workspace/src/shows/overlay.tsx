// origin: siso build. Signed, revocable OBS browser-source overlay (#shows/<id>/overlay?t=<token>).
// Shows only public fields: stepped goal, newest giver, countdown, and back-soon banner. Zero private data.
import { useHouse } from '../base/box.ts'
import type { Show } from '../base/model.ts'
import { publicOverlayOf, verifyOverlayToken } from './goals.ts'
import { formatDuration, formatGoalValue, formatMoney } from './shows.ts'
import { useShowClock } from './use-clock.ts'
import { useT } from './words.ts'

function readOverlayToken(): string | null {
  const hash = typeof window !== 'undefined' ? window.location.hash : ''
  const qIdx = hash.indexOf('?')
  if (qIdx >= 0) {
    const params = new URLSearchParams(hash.slice(qIdx + 1))
    const t = params.get('t')
    if (t) return t
  }
  if (typeof window !== 'undefined') {
    return new URLSearchParams(window.location.search).get('t')
  }
  return null
}

export function ShowOverlayView({ show }: { show: Show }) {
  const t = useT()
  const { lang, currency: houseCurrency } = useHouse()
  const now = useShowClock()
  const token = readOverlayToken()
  const valid = verifyOverlayToken(show.overlay, token)

  if (!valid) {
    return (
      <section className="ws-shw-overlay" data-closed="true" aria-label={t.obsClosed}>
        <div className="ws-shw-overlay-card">
          <h1>{t.obsClosed}</h1>
          <p>{t.obsClosedLine}</p>
        </div>
      </section>
    )
  }

  const pub = publicOverlayOf(show, now)
  const currency = show.goal?.currency || houseCurrency || 'USD'
  const goalPct = pub.goal ? Math.min(100, pub.goal.share) : 0

  return (
    <section
      className="ws-shw-overlay"
      data-warm={pub.warmth}
      data-reached={pub.goal?.reached || undefined}
      aria-label={pub.title}
    >
      {pub.backSoon ? (
        <div className="ws-shw-overlay-brb">
          <strong>{t.backSoonTitle}</strong>
          <span>{pub.title}</span>
        </div>
      ) : (
        <div className="ws-shw-overlay-stack">
          <div className="ws-shw-overlay-top">
            {pub.showCountdown && pub.countdownSec !== null ? (
              <div className="ws-shw-overlay-pill">
                <span>{pub.state === 'on' ? t.live : t.planned}</span>
                <b>{formatDuration(pub.countdownSec)}</b>
              </div>
            ) : null}
            {pub.showGiver && pub.newestGiver ? (
              <div className="ws-shw-overlay-pill ws-shw-overlay-giver">
                <span>{t.newestGiver}</span>
                <b>{pub.newestGiver.who} · {formatMoney(pub.newestGiver.amount, currency, lang)}</b>
              </div>
            ) : null}
          </div>

          {pub.showGoal && pub.goal ? (
            <div className="ws-shw-overlay-goal">
              <div className="ws-shw-overlay-goal-head">
                <div>
                  <b>{pub.goal.stepLabel}</b>
                  {pub.goal.stepThen ? <span> · {pub.goal.stepThen}</span> : null}
                </div>
                <strong>
                  {show.goal?.currency
                    ? `${formatGoalValue(pub.goal.current, show.goal, lang)} / ${formatGoalValue(pub.goal.target, show.goal, lang)}`
                    : `${pub.goal.current} / ${pub.goal.target}`}
                </strong>
              </div>
              <div className="ws-shw-overlay-bar">
                <i style={{ inlineSize: `${goalPct}%` }} />
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  )
}
