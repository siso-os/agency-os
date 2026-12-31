// origin: siso build. The host's phone-first dark stage (#shows/<id>/host): scenery + one-tap blocker fix before start,
// hold-to-start 900 ms ring (keyboard double-press), warm live goal ring, current & next cue, break at 0:00, SOS, closing gate.
import { minorDigits } from '@siso-blocks/bos'
import { BellRing, Check, ChevronLeft, Coffee, Square } from 'lucide-react'
import { Suspense } from 'react'
import { Moment, Rolling, Scenery } from '../base/art.tsx'
import { useBox, useHouse } from '../base/box.ts'
import { late } from '../base/late.ts'
import type { Show } from '../base/model.ts'
import { to } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { beginEnding, callForHelp, confirmAllPlacesClosed, endBreak, goOnAir, setPlaceState, startBreak, toggleCheck } from './acts.ts'
import { ShowAfter } from './after.tsx'
import { warmthOf } from './goals.ts'
import {
  activeBreak,
  activeHelp,
  allPlacesClosed,
  clockInZone,
  currentGoalProgress,
  currentTips,
  formatDuration,
  formatGoalValue,
  formatMoney,
  latestCrewNote,
  oneThingInWay,
  runSheetOf,
} from './shows.ts'
import { useHoldRing, useMomentFlash, useShowClock } from './use-clock.ts'
import { useT } from './words.ts'

/** The button of Safety, where that is on: it calls whoever is on duty, not the producer. */
const Help = late(() => import('../care/help.tsx').then((all) => ({ default: all.HelpButton })))
function RingGauge({ value, size = 168, stroke = 10, warm, children }: { value: number; size?: number; stroke?: number; warm?: number; children: React.ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const clamped = Math.max(0, Math.min(1, value))
  return (
    <div className="ws-shw-ring" data-warm={warm || undefined} style={{ inlineSize: size, blockSize: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--sys-line-strong)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ws-shw-ring-in">{children}</div>
    </div>
  )
}

export function ShowHost({ show }: { show: Show }) {
  const t = useT()
  const box = useBox(), safe = useHas()('care')
  const { lang, currency: houseCurrency } = useHouse()
  const now = useShowClock()
  const flash = useMomentFlash()

  const goLive = () => {
    if (goOnAir(box, show.id)) flash.play('on-air')
  }
  const hold = useHoldRing(goLive)

  const blocker = oneThingInWay(show)
  const offline = show.places.some((one) => !one.state || one.state === 'unknown' || one.state === 'down')
  const goal = currentGoalProgress(show)
  const tips = currentTips(show)
  const currency = show.goal?.currency || houseCurrency || 'USD'
  const sheet = runSheetOf(show, now)
  const activeCue = sheet.activeCueIndex >= 0 ? sheet.cues[sheet.activeCueIndex] : undefined
  const nextCue = sheet.nextCueIndex >= 0 ? sheet.cues[sheet.nextCueIndex] : undefined
  const note = latestCrewNote(show)
  const brk = activeBreak(show, now)
  const help = activeHelp(show)
  const closed = allPlacesClosed(show)
  const giftTimes = (show.talk ?? []).filter((one) => !one.held && (one.kind === 'gift' || (one.amount ?? 0) > 0)).map((one) => one.at)
  const figTimes = show.figures.filter((one) => (one.amount ?? 0) > 0).map((one) => one.at)
  const warmth = warmthOf([...giftTimes, ...figTimes], now)

  const onConfirmClosed = () => {
    if (confirmAllPlacesClosed(box, show.id)) flash.play('off-air')
  }

  const onFixBlocker = () => {
    if (!blocker) return
    if (blocker.checkId) toggleCheck(box, show.id, blocker.checkId)
    else if (blocker.placeId) setPlaceState(box, show.id, blocker.placeId, 'ready')
  }

  return (
    <section className="ws-shw-host" data-state={show.state} aria-label={show.title}>
      <header className="ws-shw-host-top">
        <a href={to('shows', show.id)} className="ws-shw-host-back"><ChevronLeft size={20} aria-hidden="true" />{show.title}</a>
        <span className="ws-shw-host-clock">{clockInZone(now, show.hostZone, lang)}</span>
        {safe ? <Suspense fallback={null}><Help /></Suspense> : null}
      </header>

      {flash.moment ? (
        <div className="ws-shw-host-moment" aria-live="polite">
          <Moment name={flash.moment} size={88} label={flash.moment === 'on-air' ? t.live : t.over} />
        </div>
      ) : null}

      {show.state === 'planned' || show.state === 'ready' ? (
        <div className="ws-shw-host-stage">
          <div className="ws-shw-host-scene" aria-hidden="true">
            <Scenery name="stage-before-show" width={196} />
          </div>

          {blocker ? (
            <div className="ws-shw-host-blocker">
              <span>{t.oneThing}</span>
              <strong>{blocker.text}</strong>
              {(blocker.checkId || blocker.placeId) ? (
                <button type="button" className="ws-shw-blocker-fix" onClick={onFixBlocker}>
                  <Check size={16} aria-hidden="true" />
                  {blocker.checkId ? t.fixNow : t.readyPlaceNow}
                </button>
              ) : null}
            </div>
          ) : (
            <p className="ws-shw-host-quiet">{t.allClear}</p>
          )}

          <button
            type="button"
            className="ws-shw-hold-btn"
            data-dim={offline || undefined}
            aria-label={hold.armed ? t.pressAgainToStart : t.holdToStart}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              hold.startHold()
            }}
            onPointerUp={hold.cancelHold}
            onPointerCancel={hold.cancelHold}
            onPointerLeave={hold.cancelHold}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                hold.keyPress()
              }
            }}
          >
            <RingGauge value={hold.armed ? 0.5 : hold.progress} size={196} stroke={12}>
              <strong>{hold.armed ? t.pressAgainToStart : hold.holding ? t.holding : t.holdToStart}</strong>
              {offline ? <small>{t.offlineDim}</small> : null}
            </RingGauge>
          </button>
        </div>
      ) : null}

      {show.state === 'on' ? (
        <div className="ws-shw-host-live">
          <div className="ws-shw-host-goal">
            <RingGauge value={goal.share !== null ? goal.share / 100 : 0} size={172} stroke={10} warm={warmth}>
              <strong>{goal.share !== null ? `${goal.share}%` : '—'}</strong>
              <small>{show.goal ? `${formatGoalValue(goal.current, show.goal, lang)} / ${formatGoalValue(show.goal.target, show.goal, lang)}` : t.goal}</small>
            </RingGauge>
            {tips.value !== null ? (
              <span className="ws-shw-host-tips">
                <Rolling value={tips.value / 10 ** minorDigits(currency)} format="currency" currency={currency} decimals={minorDigits(currency) && tips.value % 10 ** minorDigits(currency) !== 0 ? minorDigits(currency) : 0} locale={lang === 'vi' ? 'vi-VN' : 'en-GB'} plain={formatMoney(tips.value, currency, lang)} />
              </span>
            ) : null}
          </div>

          {brk ? (
            <div className="ws-shw-host-break" data-waiting={brk.waiting || undefined}>
              <strong>{brk.waiting ? '00:00' : formatDuration(brk.remainingSec)}</strong>
              <span>{brk.waiting ? t.breakWait : t.breakBtn}</span>
              <button type="button" className="ws-do" onClick={() => endBreak(box, show.id)}>{t.resumeShow}</button>
            </div>
          ) : (
            <div className="ws-shw-host-cues">
              <div className="ws-shw-host-cue-now">
                <span>{t.onNow}</span>
                <strong>{activeCue ? activeCue.cue.title : t.allClear}</strong>
                {activeCue ? (
                  <div className="ws-shw-bar"><i style={{ inlineSize: `${Math.round(activeCue.fill * 100)}%` }} /></div>
                ) : null}
              </div>
              {nextCue ? (
                <div className="ws-shw-host-cue-next">
                  <span>{t.upNext}</span>
                  <b>{nextCue.cue.title}</b>
                </div>
              ) : null}
            </div>
          )}

          <div className="ws-shw-host-note">
            <span>{t.fromLog}</span>
            <p>{note?.text || t.noHostNote}</p>
          </div>

          <footer className="ws-shw-host-acts">
            <button type="button" className="ws-shw-host-pill" onClick={(e) => { e.stopPropagation(); if (!brk) startBreak(box, show.id); else endBreak(box, show.id) }}>
              <Coffee size={18} aria-hidden="true" />{brk ? t.resumeShow : t.breakBtn}
            </button>
            <button type="button" className="ws-shw-host-pill" data-help={!!help || undefined} aria-pressed={!!help} onClick={() => callForHelp(box, show.id)}>
              <BellRing size={18} aria-hidden="true" />{help ? t.helpSent : t.helpBtn}
            </button>
            <button type="button" className="ws-shw-host-pill ws-shw-host-end" onClick={() => beginEnding(box, show.id)}>
              <Square size={16} aria-hidden="true" />{t.endBtn}
            </button>
          </footer>
        </div>
      ) : null}

      {show.state === 'ending' ? (
        <div className="ws-shw-host-stage">
          <h2>{t.closingTitle}</h2>
          <p className="ws-shw-host-quiet">{t.closingLine}</p>
          <ul className="ws-shw-host-places">
            {show.places.map((p) => (
              <li key={p.id}>
                <span>{p.name}</span>
                <b>{p.state === 'closed' ? t.markClosed : p.state === 'on' ? t.live : p.state === 'quiet' ? t.quiet : p.state === 'down' ? t.markDown : p.state === 'ready' ? t.markReady : t.unknown}</b>
              </li>
            ))}
          </ul>
          <button type="button" className="ws-do" onClick={onConfirmClosed}>{closed ? t.confirmOver : t.confirmAllClosed}</button>
        </div>
      ) : null}

      {show.state === 'over' ? (
        <div className="ws-shw-host-recap">
          <ShowAfter show={show} compact />
        </div>
      ) : null}
    </section>
  )
}
