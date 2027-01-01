// origin: siso build. The floor (#shows): full-width studio stage when 1 show is on air, equal share for 2-3,
// wall of tiles for 4+, truthful picture health and worst problem, full-width 24-hour timeline, and the week ahead.
import { useState } from 'react'
import { Activity, AlertTriangle, CalendarDays, Clock, Plus, Radio } from 'lucide-react'
import { minorDigits } from '@siso-blocks/bos'
import { Drawer } from '@siso-blocks/bos/desk'
import { Ground, Pulse, Rolling } from '../base/art.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { TONE } from '../base/glyph.tsx'
import type { PictureHealthState, Show } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Faces, Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { addShow } from './acts.ts'
import { GoalStepsStrip } from './goal-steps.tsx'
import { classifyPictureHealth, isPictureBad, pictureHealthTone } from './health.ts'
import {
  clockInZone,
  currentGoalProgress,
  currentTips,
  currentViewers,
  dayLabelInZone,
  figureAgeMinutes,
  formatDuration,
  formatMoney,
  formatWhole,
  isFigureStale,
  isLiveShow,
  lastHourSeries,
  nextWeek,
  quietMinutes,
  startedAtOf,
  timelineOf24Hours,
  worstProblem,
  zoneShort,
  type ShowProblem,
} from './shows.ts'
import { ShowTalk } from './talk.tsx'
import { useShowClock } from './use-clock.ts'
import { useT } from './words.ts'
import { Select, WhenBox } from '@siso-blocks/bos/ui'
import { called } from '../base/called.ts'

function Sparkline({ points }: { points: { at: number; value: number | null }[] }) {
  const valid = points.filter((one) => one.value !== null) as { at: number; value: number }[]
  if (valid.length < 2) return <span className="ws-shw-spark-empty">—</span>
  const minAt = points[0]!.at, maxAt = Math.max(minAt + 1, points.at(-1)!.at)
  const maxVal = Math.max(1, ...valid.map((one) => one.value))
  const w = 160, h = 36, pad = 3
  const segments: string[] = []
  let active = ''
  for (const pt of points) {
    if (pt.value === null) {
      if (active) { segments.push(active); active = '' }
      continue
    }
    const x = pad + ((pt.at - minAt) / (maxAt - minAt)) * (w - pad * 2)
    const y = h - pad - (pt.value / maxVal) * (h - pad * 2)
    active += `${active ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `
  }
  if (active) segments.push(active)
  return (
    <svg className="ws-shw-spark" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {segments.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
  )
}

function healthLabel(state: PictureHealthState, t: ReturnType<typeof useT>): string {
  if (state === 'healthy') return t.healthGood
  if (state === 'black') return t.healthBlack
  if (state === 'frozen') return t.healthFrozen
  if (state === 'silent') return t.healthSilent
  if (state === 'no-input') return t.healthNoInput
  return t.healthUnknown
}

function problemText(problem: ShowProblem, t: ReturnType<typeof useT>): string {
  if (problem.kind === 'help') return t.helpCalled
  if (problem.kind === 'place-down') return `${t.placeDown}: ${problem.placeName ?? ''}`
  if (problem.kind === 'late-start') return `${t.lateStart} ${problem.minutes ?? 5} ${t.min}`
  if (problem.kind === 'no-host') return t.noHost
  if (problem.kind === 'check-late') return `${t.checkDue}: ${problem.checkLabel ?? ''}`
  if (problem.kind === 'quiet') return `${t.quiet} ${problem.minutes ?? 6} ${t.min}`
  return `${t.stale} · ${problem.minutes ?? 2} ${t.minAgo}`
}

function StudioStage({ show, now }: { show: Show; now: number }) {
  const t = useT()
  const { lang, zone, currency: houseCurrency } = useHouse()
  const people = usePeople()
  const viewers = currentViewers(show)
  const tips = currentTips(show)
  const currency = show.goal?.currency || houseCurrency || 'USD'
  const series = lastHourSeries(show, now)
  const start = startedAtOf(show) ?? show.start
  const elapsedSec = Math.max(0, Math.floor((now - start) / 1000))
  const stale = isFigureStale(show, now)
  const quiet = quietMinutes(show, now)
  const ageMin = figureAgeMinutes(show, now)
  const problem = worstProblem(show, now)
  const hosts = show.on.map((id) => called(people.get(id), lang) || id).join(', ')
  const health = show.health ? (now - show.health.at > 30_000 ? classifyPictureHealth({ at: show.health.at }, now) : show.health) : classifyPictureHealth(undefined, now)
  const badHealth = isPictureBad(show.health, now)
  const problemHref = problem?.go === 'checks' ? to('shows', show.id, 'checks') : problem?.go === 'log' ? to('shows', show.id, 'log') : to('shows', show.id)

  return (
    <article className="ws-shw-stage" data-crit={problem?.tone === 'crit' || badHealth || undefined}>
      <div className="ws-shw-stage-grid">
        <div className="ws-shw-stage-hero">
          <div className="ws-shw-stage-ground" aria-hidden="true">
            <Ground name={(show.ground || 'aurora') as 'aurora'} />
          </div>
          <div className="ws-shw-stage-scrim" aria-hidden="true" />
          <div className="ws-shw-stage-in">
            <div className="ws-shw-stage-top">
              <a href={to('shows', show.id)} className="ws-shw-stage-title">
                <Pulse on tone={show.state === 'ending' ? 'late' : 'live'} size={12} label={show.state === 'ending' ? t.ending : t.live} />
                <span>{show.title}</span>
              </a>
              <span className="ws-shw-stage-clock">{formatDuration(elapsedSec)}</span>
            </div>

            <div className="ws-shw-stage-who">
              <Faces ids={show.on} size={32} />
              <span>{hosts || t.unknown}</span>
              <span className="ws-shw-stage-zone">{clockInZone(start, show.houseZone || zone, lang)} {zoneShort(start, show.houseZone || zone)}</span>
              <span className="ws-shw-stage-health" data-tone={pictureHealthTone(health.state)}>
                <Activity size={14} aria-hidden="true" />
                {healthLabel(health.state, t)}
              </span>
            </div>

            <div className="ws-shw-stage-nums">
              <div className="ws-shw-stage-num">
                <strong>
                  {viewers.value !== null
                    ? <Rolling value={viewers.value} format="number" locale={lang === 'vi' ? 'vi-VN' : 'en-GB'} plain={formatWhole(viewers.value, lang)} />
                    : '—'}
                </strong>
                <span>
                  {t.viewers}
                  {stale && ageMin !== null ? ` · ${ageMin} ${t.minAgo}` : quiet !== null && quiet >= 6 ? ` · ${t.quiet} ${quiet} ${t.min}` : ''}
                </span>
              </div>
              {tips.value !== null ? (
                <div className="ws-shw-stage-num ws-shw-stage-tips">
                  <strong>
                    <Rolling value={tips.value / 10 ** minorDigits(currency)} format="currency" currency={currency} decimals={minorDigits(currency) && tips.value % 10 ** minorDigits(currency) !== 0 ? minorDigits(currency) : 0} locale={lang === 'vi' ? 'vi-VN' : 'en-GB'} plain={formatMoney(tips.value, currency, lang)} />
                  </strong>
                  <span>{t.tips}</span>
                </div>
              ) : null}
              <div className="ws-shw-stage-spark">
                <Sparkline points={series} />
              </div>
            </div>

            <div className="ws-shw-stage-foot">
              {problem ? (
                <div className="ws-shw-stage-prob">
                  <span><AlertTriangle size={14} aria-hidden="true" />{problemText(problem, t)}</span>
                  <a href={problemHref}>{t.openFix}</a>
                </div>
              ) : (
                <div className="ws-shw-stage-places">
                  {show.places.map((p) => (
                    <span key={p.id}>
                      {p.name}: {p.state ? t[p.state === 'on' ? 'live' : p.state === 'down' ? 'markDown' : p.state === 'closed' ? 'markClosed' : p.state === 'quiet' ? 'quiet' : p.state === 'ready' ? 'markReady' : 'unknown'] : t.unknown}
                    </span>
                  ))}
                </div>
              )}
              <div className="ws-shw-stage-links">
                <a href={to('shows', show.id)}>{t.runSheet}</a>
                <a href={to('shows', show.id, 'host')}>{t.hostView}</a>
              </div>
            </div>
          </div>
        </div>

        <aside className="ws-shw-stage-talk">
          <ShowTalk show={show} now={now} compact maxRows={6} />
        </aside>
      </div>

      {show.goal?.steps?.length ? (
        <div className="ws-shw-stage-steps">
          <GoalStepsStrip show={show} now={now} />
        </div>
      ) : null}
    </article>
  )
}

function LiveTile({ show, now, dense }: { show: Show; now: number; dense?: boolean }) {
  const t = useT()
  const { lang, zone, currency: houseCurrency } = useHouse()
  const people = usePeople()
  const viewers = currentViewers(show)
  const goal = currentGoalProgress(show)
  const tips = currentTips(show)
  const currency = show.goal?.currency || houseCurrency || 'USD'
  const series = lastHourSeries(show, now)
  const start = startedAtOf(show) ?? show.start
  const elapsedSec = Math.max(0, Math.floor((now - start) / 1000))
  const stale = isFigureStale(show, now)
  const quiet = quietMinutes(show, now)
  const ageMin = figureAgeMinutes(show, now)
  const problem = worstProblem(show, now)
  const health = show.health ? (now - show.health.at > 30_000 ? classifyPictureHealth({ at: show.health.at }, now) : show.health) : classifyPictureHealth(undefined, now)
  const hosts = show.on.map((id) => called(people.get(id), lang) || id).join(', ')
  const problemHref = problem?.go === 'checks' ? to('shows', show.id, 'checks') : problem?.go === 'log' ? to('shows', show.id, 'log') : to('shows', show.id)

  return (
    <article className={dense ? 'ws-shw-tile ws-shw-tile-dense' : 'ws-shw-tile'} data-crit={problem?.tone === 'crit' || isPictureBad(show.health, now) || undefined}>
      <div className="ws-shw-tile-top">
        <a href={to('shows', show.id)} className="ws-shw-tile-title">
          <Pulse on tone={show.state === 'ending' ? 'late' : 'live'} size={10} label={show.state === 'ending' ? t.ending : t.live} />
          <span>{show.title}</span>
        </a>
        <span className="ws-shw-tile-clock">{formatDuration(elapsedSec)}</span>
      </div>

      <div className="ws-shw-tile-who">
        <Faces ids={show.on} size={dense ? 24 : 28} />
        <span>{hosts || t.unknown}</span>
        <span className="ws-tag" style={TONE[pictureHealthTone(health.state)]}>{healthLabel(health.state, t)}</span>
        <span className="ws-shw-tile-zone">{clockInZone(start, show.houseZone || zone, lang)} {zoneShort(start, show.houseZone || zone)}</span>
      </div>

      <div className="ws-shw-tile-fig">
        <div>
          <strong>
            {viewers.value !== null
              ? <Rolling value={viewers.value} format="number" locale={lang === 'vi' ? 'vi-VN' : 'en-GB'} plain={formatWhole(viewers.value, lang)} />
              : '—'}
          </strong>
          <span>
            {t.viewers}
            {stale && ageMin !== null ? ` · ${ageMin} ${t.minAgo}` : quiet !== null && quiet >= 6 ? ` · ${t.quiet} ${quiet} ${t.min}` : ''}
          </span>
        </div>
        {!dense ? <Sparkline points={series} /> : null}
      </div>

      {show.goal || tips.value !== null ? (
        <div className="ws-shw-tile-goal">
          {show.goal ? (
            <>
              <div className="ws-shw-bar" aria-hidden="true">
                <i style={{ inlineSize: `${goal.share !== null ? Math.min(100, goal.share) : 0}%` }} />
              </div>
              <span>{goal.share !== null ? `${goal.share}%` : '—'} {t.ofGoal}</span>
            </>
          ) : null}
          {tips.value !== null ? (
            <span className="ws-shw-tile-tips">
              <Rolling value={tips.value / 10 ** minorDigits(currency)} format="currency" currency={currency} decimals={minorDigits(currency) && tips.value % 10 ** minorDigits(currency) !== 0 ? minorDigits(currency) : 0} locale={lang === 'vi' ? 'vi-VN' : 'en-GB'} plain={formatMoney(tips.value, currency, lang)} />
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="ws-shw-tile-foot">
        {problem ? (
          <div className="ws-shw-tile-prob" style={TONE[problem.tone]}>
            <span><AlertTriangle size={14} aria-hidden="true" />{problemText(problem, t)}</span>
            <a href={problemHref} className="ws-shw-prob-btn">{t.openFix}</a>
          </div>
        ) : (
          <div className="ws-shw-tile-ok">
            <span>{show.places.map((p) => `${p.name}: ${p.state ? t[p.state === 'on' ? 'live' : p.state === 'down' ? 'markDown' : p.state === 'closed' ? 'markClosed' : p.state === 'quiet' ? 'quiet' : p.state === 'ready' ? 'markReady' : 'unknown'] : t.unknown}`).join(' · ')}</span>
            <a href={to('shows', show.id, 'host')} className="ws-quiet">{t.hostView}</a>
          </div>
        )}
      </div>
    </article>
  )
}

function Timeline24({ shows, now, zone }: { shows: Show[]; now: number; zone: string }) {
  const t = useT()
  const { lang } = useHouse()
  const people = usePeople()
  const tl = timelineOf24Hours(shows, now, zone)
  const nowPct = Math.max(0, Math.min(100, ((now - tl.from) / (tl.until - tl.from)) * 100))

  if (!tl.blocks.length) {
    return <p className="ws-shw-muted">{t.noNext24}</p>
  }

  return (
    <div className="ws-shw-tl-wrap">
      <div className="ws-shw-tl" role="region" aria-label={t.next24}>
        <div className="ws-shw-tl-ticks" aria-hidden="true">
          {tl.ticks.map((tick) => (
            <span key={tick.hour} style={{ insetInlineStart: `${tick.pct}%` }}>{tick.label}</span>
          ))}
        </div>
        <div className="ws-shw-tl-track">
          {tl.ticks.map((tick) => (
            <i key={tick.hour} className="ws-shw-tl-gridline" style={{ insetInlineStart: `${tick.pct}%` }} aria-hidden="true" />
          ))}
          <span className="ws-shw-tl-now" style={{ insetInlineStart: `${nowPct}%` }} aria-hidden="true">
            <b>{t.nowMark}</b>
          </span>
          {tl.blocks.map((block, idx) => {
            const live = isLiveShow(block.occ.show)
            const hostNames = block.occ.show.on.map((id) => called(people.get(id), lang) || id).join(', ')
            const widePct = Math.max(block.widthPct, 18)
            const safeLeft = Math.min(block.leftPct, 100 - widePct)
            return (
              <a
                key={block.occ.id}
                href={to('shows', block.occ.show.id)}
                className="ws-shw-tl-block"
                data-live={live || undefined}
                data-missing={!live && block.missingCover ? true : undefined}
                style={{ insetInlineStart: `${safeLeft}%`, inlineSize: `${widePct}%`, gridRow: (idx % 2) + 1 }}
              >
                <strong>{block.occ.show.title}</strong>
                <small>
                  {clockInZone(block.occ.start, block.occ.show.houseZone || zone, lang)} · {hostNames || t.noHost}
                  {!live && block.missingCover ? ` · ${t.missingCover}` : ''}
                </small>
              </a>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function NewShowDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT()
  const box = useBox()
  const house = useHouse()
  const people = useAll('person').filter((one) => !one.agent && !one.left)
  const [title, setTitle] = useState('')
  const [hostId, setHostId] = useState(people[0]?.id ?? '')
  const [placeName, setPlaceName] = useState('Main stage')
  const [placeUrl, setPlaceUrl] = useState('')
  const [whenLocal, setWhenLocal] = useState(() => {
    const d = new Date(Date.now() + 2 * 3_600_000)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  })
  const [minutes, setMinutes] = useState(60)
  const [hostZone, setHostZone] = useState(house.zone || 'UTC')
  const [goalLabel, setGoalLabel] = useState('Viewers')
  const [goalTarget, setGoalTarget] = useState(250)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    const parsedStart = Date.parse(whenLocal)
    const made = addShow(box, {
      title,
      on: hostId ? [hostId] : [],
      places: placeName.trim() ? [{ id: 'main', name: placeName.trim(), ...(placeUrl.trim() ? { url: placeUrl.trim() } : {}), state: 'unknown' }] : [],
      start: Number.isFinite(parsedStart) ? parsedStart : Date.now() + 3_600_000,
      minutes,
      hostZone,
      houseZone: house.zone || 'UTC',
      crew: house.me ? [{ person: house.me }] : [],
      goalLabel,
      goalTarget,
    })
    setTitle('')
    onClose()
    go('shows', made.id)
  }

  return (
    <Drawer open={open} onClose={onClose} title={t.newShow} closeLabel={t.closeDrawer}>
      <form className="ws-shw-form" onSubmit={submit}>
        <label><span>{t.title}</span><input className="ws-box" required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label><span>{t.hosts}</span>
          <Select className="ws-box" value={hostId} onChange={(e) => setHostId(e.target.value)}>
            <option value="">{t.unknown}</option>
            {people.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Select>
        </label>
        <div className="ws-shw-form-grid">
          <label><span>{t.startAt}</span><WhenBox className="ws-box" value={whenLocal} onChange={(e) => setWhenLocal(e.target.value)} /></label>
          <label><span>{t.plannedLength}</span><input className="ws-box" type="number" min={5} max={720} value={minutes} onChange={(e) => setMinutes(Number(e.target.value) || 60)} /></label>
        </div>
        <div className="ws-shw-form-grid">
          <label><span>{t.placeName}</span><input className="ws-box" value={placeName} onChange={(e) => setPlaceName(e.target.value)} /></label>
          <label><span>{t.placeUrl}</span><input className="ws-box" type="url" autoComplete="off" placeholder="https://" value={placeUrl} onChange={(e) => setPlaceUrl(e.target.value)} /></label>
        </div>
        <div className="ws-shw-form-grid">
          <label><span>{t.goalLabel}</span><input className="ws-box" value={goalLabel} onChange={(e) => setGoalLabel(e.target.value)} /></label>
          <label><span>{t.goalTarget}</span><input className="ws-box" type="number" min={0} value={goalTarget} onChange={(e) => setGoalTarget(Number(e.target.value) || 0)} /></label>
        </div>
        <label><span>{t.hostZone}</span><input className="ws-box" value={hostZone} onChange={(e) => setHostZone(e.target.value)} /></label>
        <div className="ws-shw-form-acts">
          <button type="button" className="ws-quiet" onClick={onClose}>{t.cancel}</button>
          <button type="submit" className="ws-do">{t.createShow}</button>
        </div>
      </form>
    </Drawer>
  )
}

export function ShowsFloor({ openNew }: { openNew?: boolean }) {
  const t = useT()
  const shows = useAll('show')
  const { lang, zone } = useHouse()
  const people = usePeople()
  const now = useShowClock()
  const [creating, setCreating] = useState(!!openNew)

  const live = shows.filter(isLiveShow)
  const week = nextWeek(shows, now, zone)
  const past = shows.filter((one) => one.state === 'over').sort((a, z) => z.start - a.start)
  const liveViewers = live.map((one) => currentViewers(one).value)
  const totalViewers = liveViewers.some((v) => v !== null) ? liveViewers.reduce<number>((sum, v) => sum + (v ?? 0), 0) : null

  if (!shows.length) {
    return (
      <div className="ws-sheet ws-shw">
        <Head title={t.shows}><Do icon={<Plus size={18} />} label={t.newShow} onClick={() => setCreating(true)} /></Head>
        <Nothing scene="stage-before-show" under title={t.emptyTitle} line={t.emptyLine}>
          <Do icon={<Plus size={18} />} label={t.newShow} onClick={() => setCreating(true)} />
        </Nothing>
        <NewShowDrawer open={creating} onClose={() => setCreating(false)} />
      </div>
    )
  }

  return (
    <div className="ws-sheet ws-shw">
      <Head title={t.shows}>
        <Do icon={<Plus size={18} />} label={t.newShow} onClick={() => setCreating(true)} />
      </Head>

      <div className="ws-shw-summary">
        <strong>{live.length ? `${live.length}` : '0'}</strong>
        <span>{live.length ? `${t.onAirNow} · ${formatWhole(totalViewers, lang)} ${t.viewers}` : t.noLiveNow}</span>
      </div>

      {live.length === 1 ? (
        <section className="ws-shw-sec">
          <StudioStage show={live[0]!} now={now} />
        </section>
      ) : live.length > 1 ? (
        <section className="ws-shw-sec">
          <h2>{t.onAirNow}</h2>
          <div className="ws-shw-grid" data-count={live.length >= 4 ? 'wall' : String(live.length)}>
            {live.map((show) => <LiveTile key={show.id} show={show} now={now} dense={live.length >= 4} />)}
          </div>
        </section>
      ) : null}

      <section className="ws-shw-sec">
        <h2>{t.next24}</h2>
        <Timeline24 shows={shows} now={now} zone={zone} />
      </section>

      <section className="ws-shw-sec">
        <h2>{t.thisWeek}</h2>
        {week.length > 0 ? (
          <ul className="ws-shw-rows">
            {week.map((occ) => {
              const prob = worstProblem(occ.show, now)
              return (
                <li key={occ.id}>
                  <a href={to('shows', occ.show.id)} className="ws-shw-row">
                    <div className="ws-shw-row-lead">
                      {occ.show.on.length ? <Faces ids={occ.show.on} size={32} most={2} /> : <span className="ws-shw-row-mark"><CalendarDays size={18} aria-hidden="true" /></span>}
                    </div>
                    <div className="ws-shw-row-main">
                      <b>{occ.show.title}</b>
                      <small>
                        {dayLabelInZone(occ.start, occ.show.houseZone || zone, lang)} · {clockInZone(occ.start, occ.show.houseZone || zone, lang)} ({occ.show.minutes} {t.min})
                        {occ.show.places.length ? ` · ${occ.show.places.map((p) => p.name).join(', ')}` : ''}
                      </small>
                    </div>
                    {prob ? (
                      <span className="ws-tag" style={TONE[prob.tone]}>{problemText(prob, t)}</span>
                    ) : (
                      <span className="ws-tag" style={TONE[isLiveShow(occ.show) ? 'action' : 'neutral']}>{isLiveShow(occ.show) ? t.live : t[occ.show.state === 'off' ? 'off' : occ.show.state === 'ready' ? 'ready' : 'planned']}</span>
                    )}
                  </a>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="ws-shw-muted">{t.noWeek}</p>
        )}
      </section>

      {past.length > 0 ? (
        <section className="ws-shw-sec">
          <h2>{t.over}</h2>
          <ul className="ws-shw-rows">
            {past.map((show) => {
              const goal = currentGoalProgress(show)
              return (
                <li key={show.id}>
                  <a href={to('shows', show.id, 'after')} className="ws-shw-row">
                    <div className="ws-shw-row-lead">
                      <span className="ws-shw-row-mark"><Radio size={18} aria-hidden="true" /></span>
                    </div>
                    <div className="ws-shw-row-main">
                      <b>{show.title}</b>
                      <small>{dayLabelInZone(show.start, show.houseZone || zone, lang)} · {show.on.map((id) => people.get(id)?.name ?? id).join(', ')}</small>
                    </div>
                    <span className="ws-shw-row-num">{goal.share !== null ? `${goal.share}%` : '—'}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      <NewShowDrawer open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}
