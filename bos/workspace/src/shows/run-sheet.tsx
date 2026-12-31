// origin: siso build. The run sheet (#shows/<id>): quiet overrun bar, dominant figure now, stepped goal,
// talk & gifts tab, clip mark, signed OBS overlay drawer, picture health status, checks, crew, log, and recap.
import { useState } from 'react'
import { Activity, ArrowDown, ArrowUp, Bookmark, Check, ChevronRight, Copy, ExternalLink, GripVertical, Link, Plus, RotateCcw, Smartphone, Sparkles, Trash2 } from 'lucide-react'
import { minorDigits } from '@siso-blocks/bos'
import { Drawer } from '@siso-blocks/bos/desk'
import { Moment, Rolling } from '../base/art.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { TONE } from '../base/glyph.tsx'
import { PageTabs } from '../base/list.tsx'
import type { PictureHealthState, Show, ShowPlaceState } from '../base/model.ts'
import { Opened } from '../base/opened.tsx'
import { Faces } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import {
  addCheck,
  addClip,
  addCue,
  advanceCue,
  beginEnding,
  clearHelp,
  confirmAllPlacesClosed,
  dropCue,
  ensureOverlay,
  goOnAir,
  handOverShift,
  logFigure,
  reorderShowCues,
  revokeOverlay,
  rotateOverlay,
  sendCrewNote,
  setPlaceState,
  toggleCheck,
  updateCue,
  updateOverlay,
} from './acts.ts'
import { ShowAfter } from './after.tsx'
import { GoalStepsStrip } from './goal-steps.tsx'
import { overlayHrefOf } from './goals.ts'
import { classifyPictureHealth, pictureHealthTone } from './health.ts'
import {
  activeHelp,
  clockInZone,
  currentGoalProgress,
  currentTips,
  formatDelta,
  formatDuration,
  formatMoney,
  formatWhole,
  latestHandover,
  openForHandover,
  recapOf,
  runSheetOf,
  secondsFromScript,
  wordCount,
  zoneShort,
} from './shows.ts'
import { ShowTalk } from './talk.tsx'
import { useMomentFlash, useShowClock, useSpaceKey } from './use-clock.ts'
import { useT } from './words.ts'
import { Select } from '@siso-blocks/bos/ui'

const PLACE_STATES: ShowPlaceState[] = ['unknown', 'ready', 'on', 'quiet', 'down', 'closed']

function healthLabel(state: PictureHealthState, t: ReturnType<typeof useT>): string {
  if (state === 'healthy') return t.healthGood
  if (state === 'black') return t.healthBlack
  if (state === 'frozen') return t.healthFrozen
  if (state === 'silent') return t.healthSilent
  if (state === 'no-input') return t.healthNoInput
  return t.healthUnknown
}

export function ShowRunSheet({ show, tab }: { show: Show; tab: string }) {
  const t = useT()
  const box = useBox()
  const { lang, currency: houseCurrency } = useHouse()
  const allPeople = useAll('person').filter((one) => !one.agent && !one.left)
  const people = usePeople()
  const now = useShowClock()
  const flash = useMomentFlash()

  const activeTab = ['talk', 'checks', 'log', 'after'].includes(tab) ? tab : 'run'
  const sheet = runSheetOf(show, now)
  const help = activeHelp(show)
  const goal = currentGoalProgress(show)
  const tips = currentTips(show)
  const currency = show.goal?.currency || houseCurrency || 'USD'
  const handover = latestHandover(show)
  const openNow = openForHandover(show)
  const summary = show.state === 'over' ? recapOf(show) : null
  const health = show.health ? (now - show.health.at > 30_000 ? classifyPictureHealth({ at: show.health.at }, now) : show.health) : classifyPictureHealth(undefined, now)

  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [noteText, setNoteText] = useState('')
  const [figOpen, setFigOpen] = useState(false)
  const [figPlace, setFigPlace] = useState('')
  const [figViewers, setFigViewers] = useState('')
  const [figGoal, setFigGoal] = useState('')
  const [figAmount, setFigAmount] = useState('')
  const [figReturning, setFigReturning] = useState('')
  const [cueOpen, setCueOpen] = useState(false)
  const [cueTitle, setCueTitle] = useState('')
  const [cueWords, setCueWords] = useState('')
  const [cueSec, setCueSec] = useState(180)
  const [cueWho, setCueWho] = useState(show.on[0] ?? '')
  const [checkLabel, setCheckLabel] = useState('')
  const [checkWarn, setCheckWarn] = useState(false)
  const [handTo, setHandTo] = useState(show.crew[0]?.cover ?? allPeople[0]?.id ?? '')
  const [handNote, setHandNote] = useState('')
  const [obsOpen, setObsOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [clipSaved, setClipSaved] = useState(false)

  const onNext = () => {
    if (show.state === 'planned' || show.state === 'ready') flash.play('on-air')
    advanceCue(box, show.id)
  }

  useSpaceKey(activeTab === 'run' && show.state !== 'over' && show.state !== 'off' && !figOpen && !cueOpen && !obsOpen, onNext)

  const onGoLive = () => {
    if (goOnAir(box, show.id)) flash.play('on-air')
  }

  const onConfirmClosed = () => {
    if (confirmAllPlacesClosed(box, show.id)) flash.play('off-air')
  }

  const onOpenObs = () => {
    ensureOverlay(box, show.id)
    setCopied(false)
    setObsOpen(true)
  }

  const onCopyObs = () => {
    const href = overlayHrefOf(show)
    if (!href) return
    const full = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}${href}` : href
    void navigator.clipboard?.writeText(full).catch(() => undefined)
    setCopied(true)
  }

  const onMarkClip = () => {
    const cur = sheet.activeCueIndex >= 0 ? sheet.cues[sheet.activeCueIndex] : undefined
    addClip(box, show.id, cur ? cur.cue.title : t.markClip, 60, cur?.cue.id, now)
    setClipSaved(true)
  }

  const onAddCue = (e: React.FormEvent) => {
    e.preventDefault()
    if (!cueTitle.trim()) return
    addCue(box, show.id, { title: cueTitle, seconds: cueSec, words: cueWords || undefined, who: cueWho || undefined })
    setCueTitle('')
    setCueWords('')
    setCueSec(180)
    setCueOpen(false)
  }

  const onLogFigure = (e: React.FormEvent) => {
    e.preventDefault()
    const num = (s: string) => (s.trim() === '' ? null : Number(s))
    const prevShare = goal.share ?? 0
    const prevTip = tips.value ?? 0
    const nextGoal = num(figGoal)
    const rawAmount = num(figAmount)
    const nextAmountCents = rawAmount === null ? undefined : Math.round(rawAmount * 10 ** minorDigits(currency))
    logFigure(box, show.id, {
      place: figPlace || undefined,
      viewers: num(figViewers),
      goal: nextGoal,
      amount: nextAmountCents,
      returning: num(figReturning),
    })
    if (show.goal && show.goal.target > 0 && nextGoal !== null && prevShare < 100 && (nextGoal / show.goal.target) * 100 >= 100) {
      flash.play('goal-reached')
    } else if (nextAmountCents !== undefined && nextAmountCents > prevTip) {
      flash.play('money-arrives')
    }
    setFigViewers('')
    setFigGoal('')
    setFigAmount('')
    setFigReturning('')
    setFigOpen(false)
  }

  const onHandOver = (e: React.FormEvent) => {
    e.preventDefault()
    if (handOverShift(box, show.id, handTo, handNote)) {
      setHandNote('')
      flash.play('shift-handed-over')
    }
  }

  const momentLabel = (name: NonNullable<typeof flash.moment>) => {
    if (name === 'goal-reached') return t.goalReached
    if (name === 'money-arrives') return t.tipLogged
    if (name === 'shift-handed-over') return t.handedOver
    return name === 'on-air' ? t.live : t.over
  }

  const onSendNote = (e: React.FormEvent) => {
    e.preventDefault()
    if (sendCrewNote(box, show.id, noteText)) setNoteText('')
  }

  const deltaTone = sheet.deltaMs > 60_000 ? 'crit' : sheet.deltaMs > 0 ? 'warn' : sheet.deltaMs < 0 ? 'ok' : 'neutral'
  const deltaWord = sheet.deltaMs > 0 ? t.behind : sheet.deltaMs < 0 ? t.ahead : t.onTime

  const whoName = (id?: string) => (id ? people.get(id)?.name ?? id : '')
  const placeLabel = (state?: ShowPlaceState) => {
    if (state === 'on') return t.markOn
    if (state === 'ready') return t.markReady
    if (state === 'quiet') return t.markQuiet
    if (state === 'down') return t.markDown
    if (state === 'closed') return t.markClosed
    return t.markUnknown
  }
  const entryKindLabel = (kind: Show['log'][number]['kind']) => {
    if (kind === 'state') return t.logState
    if (kind === 'cue') return t.logCue
    if (kind === 'check') return t.logCheck
    if (kind === 'note') return t.logNote
    if (kind === 'break') return t.logBreak
    if (kind === 'break-end') return t.logBreakEnd
    if (kind === 'help') return t.logHelp
    if (kind === 'help-clear') return t.logHelpClear
    if (kind === 'place') return t.logPlace
    if (kind === 'figure') return t.logReading
    if (kind === 'closed') return t.logClosed
    if (kind === 'recap') return t.logRecap
    if (kind === 'clip') return t.logClip
    if (kind === 'talk') return t.logTalk
    if (kind === 'overlay') return t.logOverlay
    if (kind === 'health') return t.logHealth
    return t.logHandover
  }
  const entryTextLabel = (entry: Show['log'][number]) => {
    if (entry.kind === 'state') {
      if (entry.text === 'on') return t.live
      if (entry.text === 'ready') return t.ready
      if (entry.text === 'ending') return t.ending
      if (entry.text === 'over') return t.over
      if (entry.text === 'off') return t.off
      if (entry.text === 'planned') return t.planned
    }
    if (entry.kind === 'closed' && entry.text === 'all-closed') return t.confirmAllClosed
    if (entry.kind === 'recap' && entry.text === 'agent-draft') return t.byAgent
    return entry.text || entryKindLabel(entry.kind)
  }

  const hasNextCue = sheet.activeCueIndex >= 0 || sheet.nextCueIndex >= 0
  const obsHref = overlayHrefOf(show)
  const lateNow = sheet.deltaMs > 0

  return (
    <Opened
      open
      wide
      title={show.title}
      description={`${clockInZone(show.start, show.hostZone, lang)} ${zoneShort(show.start, show.hostZone)} · ${clockInZone(show.start, show.houseZone, lang)} ${zoneShort(show.start, show.houseZone)}`}
      onClose={() => go('shows')}
      aside={
        <div className="ws-shw-aside-acts">
          {show.state !== 'over' && show.state !== 'off' ? (
            <button type="button" className="ws-quiet" onClick={onOpenObs}><Link size={16} aria-hidden="true" />{t.obsTitle}</button>
          ) : null}
          <a href={to('shows', show.id, 'host')} className="ws-quiet"><Smartphone size={16} aria-hidden="true" />{t.hostView}</a>
          {activeTab === 'run' && hasNextCue && show.state !== 'over' && show.state !== 'off' ? (
            <Do icon={<ChevronRight size={18} />} label={t.next} onClick={onNext} />
          ) : show.state === 'planned' || show.state === 'ready' ? (
            <Do icon={<ChevronRight size={18} />} label={t.startShow} onClick={onGoLive} />
          ) : show.state === 'ending' ? (
            <Do icon={<Check size={18} />} label={t.confirmAllClosed} onClick={onConfirmClosed} />
          ) : null}
        </div>
      }
    >
      <div className="ws-shw-run">
        {flash.moment ? (
          <div className="ws-shw-moment" aria-live="polite">
            <Moment name={flash.moment} size={72} label={momentLabel(flash.moment)} />
          </div>
        ) : null}

        {help ? (
          <div className="ws-shw-alert" style={TONE.crit}>
            <span>{t.helpCalled} · {whoName(help.by)}</span>
            <button type="button" className="ws-quiet" onClick={() => clearHelp(box, show.id)}>{t.clearHelp}</button>
          </div>
        ) : null}

        {summary ? (
          activeTab === 'after' ? null : (
            <section className="ws-shw-clockbar ws-shw-clockbar-over">
              <div className="ws-shw-hero-stat">
                <strong>{summary.lengthMin} {t.min}</strong>
                <span>{t.length}</span>
              </div>
              <div className="ws-shw-times">
                <div className="ws-shw-times-key">
                  <span>{t.bestMinute}</span>
                  <b>{summary.bestMinute ? formatWhole(summary.bestMinute.viewers, lang) : '—'}</b>
                </div>
                <div className="ws-shw-times-key">
                  <span>{t.goal}</span>
                  <b>{summary.goalShare !== null ? `${summary.goalShare}%` : '—'}</b>
                </div>
                <div>
                  <span>{t.cameBack}</span>
                  <b>{formatWhole(summary.returning, lang)}</b>
                </div>
              </div>
            </section>
          )
        ) : (
          <section className="ws-shw-clockbar">
            <div className="ws-shw-delta">
              <strong style={TONE[deltaTone]}>{sheet.deltaMs === 0 ? '00:00' : formatDelta(sheet.deltaMs)}</strong>
              <span>{deltaWord}</span>
            </div>
            <div className="ws-shw-times">
              <div data-key={lateNow ? undefined : true}>
                <span>{t.elapsed}</span>
                <b>{formatDuration(Math.floor(sheet.elapsedMs / 1000))}</b>
              </div>
              <div>
                <span>{t.planEnd}</span>
                <b>{clockInZone(sheet.plannedEnd, show.houseZone, lang)}</b>
              </div>
              <div data-key={lateNow || undefined}>
                <span>{t.newEnd}</span>
                <b style={lateNow ? TONE.crit : undefined}>
                  {clockInZone(sheet.projectedEnd, show.houseZone, lang)} {zoneShort(sheet.projectedEnd, show.houseZone)}
                </b>
              </div>
              <div>
                <span>{t.hostTime}</span>
                <b>{clockInZone(now, show.hostZone, lang)} {zoneShort(now, show.hostZone)}</b>
              </div>
              {tips.value !== null || show.goal ? (
                <div>
                  <span>{tips.value !== null ? t.tips : t.goal}</span>
                  <b>
                    {tips.value !== null ? (
                      <Rolling value={tips.value / 10 ** minorDigits(currency)} format="currency" currency={currency} decimals={minorDigits(currency) && tips.value % 10 ** minorDigits(currency) !== 0 ? minorDigits(currency) : 0} locale={lang === 'vi' ? 'vi-VN' : 'en-GB'} plain={formatMoney(tips.value, currency, lang)} />
                    ) : goal.share !== null ? (
                      <Rolling value={goal.share / 100} format="percent" locale={lang === 'vi' ? 'vi-VN' : 'en-GB'} plain={`${goal.share}%`} />
                    ) : '—'}
                  </b>
                </div>
              ) : null}
              <div>
                <span>{t.logHealth}</span>
                <b className="ws-shw-health-inline" style={TONE[pictureHealthTone(health.state)]}>
                  <Activity size={14} aria-hidden="true" />
                  {healthLabel(health.state, t)}
                </b>
              </div>
            </div>
          </section>
        )}

        {show.goal?.steps?.length && show.state !== 'over' ? <GoalStepsStrip show={show} now={now} /> : null}

        <PageTabs
          label={show.title}
          at={activeTab}
          all={[
            { id: 'run', label: t.runSheet, href: to('shows', show.id) },
            { id: 'talk', label: t.talk, href: to('shows', show.id, 'talk') },
            { id: 'checks', label: t.checksCrew, href: to('shows', show.id, 'checks') },
            { id: 'log', label: t.log, href: to('shows', show.id, 'log') },
            { id: 'after', label: t.after, href: to('shows', show.id, 'after') },
          ]}
        />

        {activeTab === 'run' ? (
          <div className="ws-shw-run-body">
            <div className="ws-shw-sec-head">
              <h2>{t.cues} <small className="ws-shw-muted">{t.spaceHint}</small></h2>
              <div className="ws-shw-sec-acts">
                <button type="button" className="ws-quiet" onClick={onMarkClip}>
                  <Bookmark size={16} aria-hidden="true" />
                  {clipSaved ? t.showUpdated : t.markClip}
                </button>
                <button type="button" className="ws-quiet" onClick={() => setFigOpen(true)}>{t.logFigure}</button>
                <button type="button" className="ws-quiet" onClick={() => setCueOpen(true)}><Plus size={16} aria-hidden="true" />{t.addCue}</button>
                {show.state === 'on' ? <button type="button" className="ws-quiet" onClick={() => beginEnding(box, show.id)}>{t.beginEnd}</button> : null}
              </div>
            </div>

            <ol className="ws-shw-cues">
              {sheet.cues.map((timing) => {
                const { cue, index, status, projectedStart, projectedEnd, fill, overrunSec } = timing
                const wCount = wordCount(cue.words)
                const estSec = secondsFromScript(cue.words)
                return (
                  <li
                    key={cue.id}
                    className="ws-shw-cue"
                    data-status={status}
                    data-over={(status === 'on' && overrunSec > 0) || undefined}
                    draggable
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', cue.id); e.dataTransfer.effectAllowed = 'move'; setDragIdx(index) }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null && dragIdx !== index) reorderShowCues(box, show.id, dragIdx, index)
                      setDragIdx(null)
                    }}
                  >
                    <div className="ws-shw-cue-fill" style={{ inlineSize: `${Math.round(fill * 100)}%` }} aria-hidden="true" />
                    <span className="ws-shw-cue-grip" aria-hidden="true"><GripVertical size={16} /></span>
                    <div className="ws-shw-cue-time">
                      <b>{clockInZone(projectedStart, show.houseZone, lang)}</b>
                      <small>{formatDuration(cue.seconds)}</small>
                    </div>
                    <div className="ws-shw-cue-main">
                      <div className="ws-shw-cue-head">
                        <strong>{cue.title}</strong>
                        {status === 'on' ? <span className="ws-tag" style={TONE[overrunSec > 0 ? 'crit' : 'action']}>{overrunSec > 0 ? `${t.overrun} ${formatDuration(overrunSec)}` : t.onNow}</span> : null}
                        {status === 'next' ? <span className="ws-tag" style={TONE.neutral}>{t.upNext}</span> : null}
                      </div>
                      {cue.words ? <p>{cue.words}</p> : null}
                      <small className="ws-shw-muted">
                        {cue.who ? whoName(cue.who) : t.unknown}
                        {wCount ? ` · ${wCount} w (~${formatDuration(estSec)})` : ''}
                        {` · ${clockInZone(projectedStart, show.houseZone, lang)}–${clockInZone(projectedEnd, show.houseZone, lang)}`}
                      </small>
                    </div>
                    <div className="ws-shw-cue-acts">
                      {status !== 'done' && estSec > 0 && estSec !== cue.seconds ? (
                        <button type="button" className="ws-quiet" onClick={() => updateCue(box, show.id, cue.id, { seconds: estSec })} title={t.useWords}>
                          {t.useEstimate} ~{formatDuration(estSec)}
                        </button>
                      ) : null}
                      <button type="button" className="ws-quiet" aria-label={t.moveUp} disabled={index === 0} onClick={() => reorderShowCues(box, show.id, index, index - 1)}><ArrowUp size={16} /></button>
                      <button type="button" className="ws-quiet" aria-label={t.moveDown} disabled={index === sheet.cues.length - 1} onClick={() => reorderShowCues(box, show.id, index, index + 1)}><ArrowDown size={16} /></button>
                      <button type="button" className="ws-quiet" aria-label={t.remove} onClick={() => dropCue(box, show.id, cue.id)}><Trash2 size={16} /></button>
                    </div>
                  </li>
                )
              })}
            </ol>

            {show.places.length > 0 ? (
              <section className="ws-shw-sec">
                <h3>{t.places}</h3>
                <ul className="ws-shw-rows">
                  {show.places.map((place) => (
                    <li key={place.id} className="ws-shw-row">
                      <div className="ws-shw-row-main">
                        <b>{place.name}</b>
                        <small>
                          {place.url ? <a href={place.url} target="_blank" rel="noopener noreferrer">{t.openLink} <ExternalLink size={12} aria-hidden="true" /></a> : t.noPlaceUrl}
                        </small>
                      </div>
                      <Select
                        className="ws-box ws-shw-select"
                        aria-label={place.name}
                        value={place.state ?? 'unknown'}
                        onChange={(e) => setPlaceState(box, show.id, place.id, e.target.value as ShowPlaceState)}
                      >
                        {PLACE_STATES.map((st) => <option key={st} value={st}>{placeLabel(st)}</option>)}
                      </Select>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <form className="ws-shw-note-bar" onSubmit={onSendNote}>
              <input className="ws-box" value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={t.notePlaceholder} aria-label={t.sendNote} />
              <button type="submit" className="ws-quiet">{t.sendNote}</button>
            </form>
          </div>
        ) : null}

        {activeTab === 'talk' ? <ShowTalk show={show} now={now} /> : null}

        {activeTab === 'checks' ? (
          <div className="ws-shw-split">
            <section className="ws-shw-sec">
              <h3>{t.checks}</h3>
              <ul className="ws-shw-rows">
                {show.checks.map((check) => (
                  <li key={check.id} className="ws-shw-row">
                    <label className="ws-shw-check">
                      <input type="checkbox" checked={!!check.done} onChange={() => toggleCheck(box, show.id, check.id)} />
                      <span>
                        <b>{check.label}</b>
                        <small>{check.who ? whoName(check.who) : t.unknown}{check.warnOnly ? ` · ${t.warnOnly}` : ''}</small>
                      </span>
                    </label>
                    {check.done ? <span className="ws-tag" style={TONE.ok}>{t.done}</span> : null}
                  </li>
                ))}
              </ul>
              <form className="ws-shw-inline-add" onSubmit={(e) => {
                e.preventDefault()
                if (!checkLabel.trim()) return
                addCheck(box, show.id, checkLabel, show.crew[0]?.person, checkWarn)
                setCheckLabel('')
                setCheckWarn(false)
              }}>
                <input className="ws-box" value={checkLabel} onChange={(e) => setCheckLabel(e.target.value)} placeholder={t.checkLabel} aria-label={t.checkLabel} />
                <label className="ws-shw-tick"><input type="checkbox" checked={checkWarn} onChange={(e) => setCheckWarn(e.target.checked)} />{t.warnOnly}</label>
                <button type="submit" className="ws-quiet">{t.addCheck}</button>
              </form>
            </section>

            <section className="ws-shw-sec">
              <h3>{t.crew}</h3>
              <ul className="ws-shw-rows">
                {show.crew.map((member) => (
                  <li key={member.person} className="ws-shw-row">
                    <Faces ids={[member.person]} size={32} />
                    <div className="ws-shw-row-main">
                      <b>{whoName(member.person)}</b>
                      <small>{member.role || ''}{member.cover ? ` · ${whoName(member.cover)} ${t.covers}` : ''}</small>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="ws-shw-handover">
                <h3>{t.handoverTitle}</h3>
                {handover ? (
                  <p className="ws-shw-muted">
                    {t.handedTo} <b>{whoName(handover.to)}</b> · {clockInZone(handover.at, show.houseZone, lang)}{handover.text ? ` · ${handover.text}` : ''}
                  </p>
                ) : null}
                <p className="ws-shw-muted">
                  {t.openNow}: {openNow.openChecks.length || openNow.openPlaces.length || openNow.helpOpen || openNow.activeCue
                    ? [
                        openNow.helpOpen ? t.helpCalled : null,
                        openNow.openChecks.length ? `${openNow.openChecks.length} ${t.openChecksWord}` : null,
                        openNow.openPlaces.length ? `${openNow.openPlaces.length} ${t.openPlacesWord}` : null,
                        openNow.activeCue ? `${t.onNow}: ${openNow.activeCue}` : null,
                      ].filter(Boolean).join(' · ')
                    : t.noOpenHandover}
                </p>
                <form className="ws-shw-inline-add" onSubmit={onHandOver}>
                  <Select className="ws-box ws-shw-select" aria-label={t.handoverTo} value={handTo} onChange={(e) => setHandTo(e.target.value)}>
                    {allPeople.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
                  </Select>
                  <input className="ws-box" value={handNote} onChange={(e) => setHandNote(e.target.value)} placeholder={t.handoverNote} aria-label={t.handoverNote} />
                  <button type="submit" className="ws-quiet">{t.handoverBtn}</button>
                </form>
              </div>
            </section>
          </div>
        ) : null}

        {activeTab === 'log' ? (
          <section className="ws-shw-sec">
            <div className="ws-shw-sec-head">
              <h3>{t.log}</h3>
              <button type="button" className="ws-quiet" onClick={() => setFigOpen(true)}>{t.logFigure}</button>
            </div>
            {show.log.length ? (
              <ul className="ws-shw-rows">
                {[...show.log].reverse().map((entry) => (
                  <li key={entry.id} className="ws-shw-row">
                    <span className="ws-shw-row-num">{clockInZone(entry.at, show.houseZone, lang)}</span>
                    <div className="ws-shw-row-main">
                      <b>{entryTextLabel(entry)}</b>
                      <small>{whoName(entry.by)} · {entryKindLabel(entry.kind)}</small>
                    </div>
                    {entry.level === 'crit' ? <span className="ws-tag" style={TONE.crit}>!</span> : entry.level === 'warn' ? <span className="ws-tag" style={TONE.warn}>!</span> : null}
                  </li>
                ))}
              </ul>
            ) : <p className="ws-shw-muted">{t.noLog}</p>}
          </section>
        ) : null}

        {activeTab === 'after' ? <ShowAfter show={show} /> : null}
      </div>

      <Drawer open={cueOpen} onClose={() => setCueOpen(false)} title={t.addCue} closeLabel={t.closeDrawer}>
        <form className="ws-shw-form" onSubmit={onAddCue}>
          <label><span>{t.cueTitle}</span><input className="ws-box" required value={cueTitle} onChange={(e) => setCueTitle(e.target.value)} /></label>
          <label>
            <span>{t.script} <small className="ws-shw-muted">({wordCount(cueWords)} · {t.wpmHint})</small></span>
            <textarea className="ws-box" rows={4} value={cueWords} onChange={(e) => {
              setCueWords(e.target.value)
              const est = secondsFromScript(e.target.value)
              if (est > 0) setCueSec(est)
            }} />
          </label>
          <div className="ws-shw-form-grid">
            <label><span>{t.cueLength}</span><input className="ws-box" type="number" min={10} value={cueSec} onChange={(e) => setCueSec(Number(e.target.value) || 60)} /></label>
            <label><span>{t.who}</span>
              <Select className="ws-box" value={cueWho} onChange={(e) => setCueWho(e.target.value)}>
                <option value="">{t.unknown}</option>
                {show.on.map((id) => <option key={id} value={id}>{whoName(id)}</option>)}
              </Select>
            </label>
          </div>
          <div className="ws-shw-form-acts">
            <button type="button" className="ws-quiet" onClick={() => setCueOpen(false)}>{t.cancel}</button>
            <button type="submit" className="ws-do">{t.addCue}</button>
          </div>
        </form>
      </Drawer>

      <Drawer open={figOpen} onClose={() => setFigOpen(false)} title={t.logFigure} closeLabel={t.closeDrawer}>
        <form className="ws-shw-form" onSubmit={onLogFigure}>
          <label><span>{t.place}</span>
            <Select className="ws-box" value={figPlace} onChange={(e) => setFigPlace(e.target.value)}>
              <option value="">{t.allPlaces}</option>
              {show.places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </label>
          <div className="ws-shw-form-grid">
            <label><span>{t.viewers}</span><input className="ws-box" type="number" min={0} placeholder="—" value={figViewers} onChange={(e) => setFigViewers(e.target.value)} /></label>
            <label><span>{t.goalValue}</span><input className="ws-box" type="number" min={0} placeholder="—" value={figGoal} onChange={(e) => setFigGoal(e.target.value)} /></label>
          </div>
          <div className="ws-shw-form-grid">
            <label><span>{t.tipsInput} ({currency})</span><input className="ws-box" type="number" min={0} step="0.01" placeholder="—" value={figAmount} onChange={(e) => setFigAmount(e.target.value)} /></label>
            <label><span>{t.returning}</span><input className="ws-box" type="number" min={0} placeholder="—" value={figReturning} onChange={(e) => setFigReturning(e.target.value)} /></label>
          </div>
          <div className="ws-shw-form-acts">
            <button type="button" className="ws-quiet" onClick={() => setFigOpen(false)}>{t.cancel}</button>
            <button type="submit" className="ws-do">{t.save}</button>
          </div>
        </form>
      </Drawer>

      <Drawer open={obsOpen} onClose={() => setObsOpen(false)} title={t.obsTitle} closeLabel={t.closeDrawer}>
        <div className="ws-shw-form">
          <p className="ws-shw-muted">{t.obsLine}</p>
          {show.overlay && !show.overlay.revoked && obsHref ? (
            <>
              <div className="ws-shw-obs-url">
                <code>{obsHref}</code>
                <button type="button" className="ws-quiet" onClick={onCopyObs}><Copy size={16} aria-hidden="true" />{copied ? t.obsCopied : t.obsCopy}</button>
              </div>
              <div className="ws-shw-obs-toggles">
                <label className="ws-shw-tick"><input type="checkbox" checked={!!show.overlay.showGoal} onChange={(e) => updateOverlay(box, show.id, { showGoal: e.target.checked })} />{t.obsShowGoal}</label>
                <label className="ws-shw-tick"><input type="checkbox" checked={!!show.overlay.showGiver} onChange={(e) => updateOverlay(box, show.id, { showGiver: e.target.checked })} />{t.obsShowGiver}</label>
                <label className="ws-shw-tick"><input type="checkbox" checked={!!show.overlay.showCountdown} onChange={(e) => updateOverlay(box, show.id, { showCountdown: e.target.checked })} />{t.obsShowCountdown}</label>
                <label className="ws-shw-tick"><input type="checkbox" checked={!!show.overlay.backSoon} onChange={(e) => updateOverlay(box, show.id, { backSoon: e.target.checked })} />{t.obsBackSoon}</label>
              </div>
              <div className="ws-shw-form-acts">
                <a href={obsHref} className="ws-quiet"><ExternalLink size={16} aria-hidden="true" />{t.obsOpen}</a>
                <button type="button" className="ws-quiet" onClick={() => rotateOverlay(box, show.id)}><RotateCcw size={16} aria-hidden="true" />{t.obsRotate}</button>
                <button type="button" className="ws-quiet" onClick={() => revokeOverlay(box, show.id)}>{t.obsRevoke}</button>
              </div>
            </>
          ) : (
            <div className="ws-shw-form-acts">
              <span className="ws-shw-muted">{t.obsClosed}</span>
              <button type="button" className="ws-do" onClick={() => rotateOverlay(box, show.id)}><Sparkles size={16} aria-hidden="true" />{t.obsRotate}</button>
            </div>
          )}
        </div>
      </Drawer>
    </Opened>
  )
}
