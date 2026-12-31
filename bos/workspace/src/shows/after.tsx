// origin: siso build. After-show recap: large viewer curve with cues, film link from Files, studio clips,
// shared handover summary, per-place totals, comparison with last five shows, medals, and three editable sentences.
import { useState } from 'react'
import { Bookmark, Film, Plus, Sparkles } from 'lucide-react'
import { Award } from '../base/art.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import type { Show } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { addClip, attachFilm, draftAgentRecap, saveRecap } from './acts.ts'
import { clockInZone, compareLastFive, formatDuration, formatGoalValue, formatWhole, latestHandover, recapOf, showMedals, viewerCurveOf } from './shows.ts'
import { useT } from './words.ts'
import { Select } from '@siso-blocks/bos/ui'

function ViewerCurveChart({ show }: { show: Show }) {
  const t = useT()
  const { lang } = useHouse()
  const curve = viewerCurveOf(show)
  if (!curve) return null

  const w = 640, h = 230, padL = 44, padR = 16, padT = 18, padB = 42
  const plotW = w - padL - padR
  const plotH = h - padT - padB
  const toX = (xPct: number) => padL + (xPct / 100) * plotW
  const toY = (yPct: number) => padT + plotH - (yPct / 100) * plotH
  const lineD = curve.points.map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.xPct).toFixed(1)},${toY(pt.yPct).toFixed(1)}`).join(' ')
  const areaD = `${lineD} L${toX(curve.points.at(-1)!.xPct).toFixed(1)},${(padT + plotH).toFixed(1)} L${toX(curve.points[0]!.xPct).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
  const peak = curve.points.reduce((best, one) => (one.viewers > best.viewers ? one : best), curve.points[0]!)

  return (
    <section className="ws-shw-sec">
      <div className="ws-shw-sec-head">
        <h3>{t.viewerCurveTitle}</h3>
        <span className="ws-shw-muted">{formatWhole(curve.maxViewers, lang)} {t.viewers}</span>
      </div>
      <div className="ws-shw-curve-wrap">
        <svg className="ws-shw-curve" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.viewerCurveTitle}>
          <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} className="ws-shw-curve-axis" />
          <line x1={padL} y1={padT + plotH} x2={w - padR} y2={padT + plotH} className="ws-shw-curve-axis" />
          <line x1={padL} y1={padT + plotH / 2} x2={w - padR} y2={padT + plotH / 2} className="ws-shw-curve-grid" />
          <text x={padL - 8} y={padT + 6} textAnchor="end" className="ws-shw-curve-lbl">{formatWhole(curve.maxViewers, lang)}</text>
          <text x={padL - 8} y={padT + plotH / 2 + 4} textAnchor="end" className="ws-shw-curve-lbl">{formatWhole(Math.round(curve.maxViewers / 2), lang)}</text>
          <text x={padL - 8} y={padT + plotH} textAnchor="end" className="ws-shw-curve-lbl">0</text>
          {curve.cues.map((cue) => (
            <g key={cue.id}>
              <line x1={toX(cue.xPct)} y1={padT} x2={toX(cue.xPct)} y2={padT + plotH} className="ws-shw-curve-cue" />
              <text x={toX(cue.xPct) + 4} y={h - 12} className="ws-shw-curve-lbl">{cue.title.slice(0, 14)}</text>
            </g>
          ))}
          <path d={areaD} className="ws-shw-curve-area" />
          <path d={lineD} className="ws-shw-curve-line" />
          <circle cx={toX(peak.xPct)} cy={toY(peak.yPct)} r={5} className="ws-shw-curve-peak" />
        </svg>
      </div>
    </section>
  )
}

export function ShowAfter({ show, compact }: { show: Show; compact?: boolean }) {
  const t = useT()
  const box = useBox()
  const { lang } = useHouse()
  const people = usePeople()
  const allShows = useAll('show')
  const files = useAll('file').filter((one) => !one.bin)
  const summary = recapOf(show)
  const cmp = compareLastFive(show, allShows)
  const medals = showMedals(show, allShows)
  const handover = latestHandover(show)
  const latest = summary.latestRecap
  const linkedFilm = show.film ? files.find((one) => one.id === show.film) : undefined
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<[string, string, string]>(() => latest?.learned ?? ['', '', ''])
  const [clipTitle, setClipTitle] = useState('')
  const [clipSec, setClipSec] = useState(45)

  if (show.state !== 'over' && show.state !== 'ending') {
    return (
      <Nothing scene="studio-set" under title={t.reopen} line={t.reopenLine} />
    )
  }

  const startEdit = () => {
    setDraft(latest?.learned ?? ['', '', ''])
    setEditing(true)
  }

  const onAgentDraft = () => {
    const made = draftAgentRecap(box, show.id, lang)
    if (made) {
      setDraft(made)
      setEditing(false)
    }
  }

  const onSave = () => {
    saveRecap(box, show.id, draft, false)
    setEditing(false)
  }

  const onAddClip = (e: React.FormEvent) => {
    e.preventDefault()
    if (!clipTitle.trim()) return
    addClip(box, show.id, clipTitle, clipSec)
    setClipTitle('')
  }

  const whoName = (id: string) => people.get(id)?.name ?? id
  const deltaStr = (n: number | null, suffix = '') => (n === null ? '—' : `${n > 0 ? '+' : ''}${n}${suffix}`)

  return (
    <div className={compact ? 'ws-shw-after ws-shw-after-compact' : 'ws-shw-after'}>
      {medals.length > 0 ? (
        <div className="ws-shw-medals">
          {medals.map((name) => (
            <div key={name} className="ws-shw-medal">
              <Award name={name} tier={name === 'longest-show' ? 'gold' : 'bronze'} size={56} label={name === 'longest-show' ? t.longestShowMedal : t.firstShowMedal} />
              <span>{name === 'longest-show' ? t.longestShowMedal : t.firstShowMedal}</span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="ws-shw-metrics">
        <div>
          <span>{t.length}</span>
          <strong>{summary.lengthMin} {t.min}</strong>
          <small>{t.planned}: {summary.plannedMin} {t.min}</small>
        </div>
        <div>
          <span>{t.bestMinute}</span>
          <strong>{summary.bestMinute ? formatWhole(summary.bestMinute.viewers, lang) : '—'}</strong>
          <small>{summary.bestMinute ? t.viewers : t.unknown}</small>
        </div>
        <div>
          <span>{t.goal}</span>
          <strong>{summary.goalShare !== null ? `${summary.goalShare}%` : '—'}</strong>
          <small>{show.goal ? `${formatGoalValue(summary.goalCurrent, show.goal, lang)} / ${formatGoalValue(show.goal.target, show.goal, lang)}` : '—'}</small>
        </div>
        <div>
          <span>{t.cameBack}</span>
          <strong>{formatWhole(summary.returning, lang)}</strong>
          <small>{t.viewers}</small>
        </div>
      </div>

      {!compact ? <ViewerCurveChart show={show} /> : null}

      {summary.perPlace.length > 0 ? (
        <section className="ws-shw-sec">
          <h3>{t.perPlace}</h3>
          <ul className="ws-shw-rows">
            {summary.perPlace.map((place) => (
              <li key={place.id} className="ws-shw-row">
                <div className="ws-shw-row-main">
                  <b>{place.name}</b>
                </div>
                <span className="ws-shw-row-num">{formatWhole(place.viewers, lang)}</span>
                <span className="ws-shw-row-sub">{t.cameBack}: {formatWhole(place.returning, lang)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!compact ? (
        <div className="ws-shw-split">
          <section className="ws-shw-sec">
            <h3>{t.filmTitle}</h3>
            <div className="ws-shw-film-row">
              <Film size={18} aria-hidden="true" />
              <span>{linkedFilm ? linkedFilm.name : t.noFilm}</span>
            </div>
            {files.length > 0 ? (
              <Select
                className="ws-box"
                aria-label={t.chooseFilm}
                value={show.film ?? ''}
                onChange={(e) => attachFilm(box, show.id, e.target.value || undefined)}
              >
                <option value="">{t.noFilm}</option>
                {files.map((file) => <option key={file.id} value={file.id}>{file.name}</option>)}
              </Select>
            ) : null}
          </section>

          <section className="ws-shw-sec">
            <h3>{t.clipsTitle}</h3>
            {(show.clips?.length ?? 0) > 0 ? (
              <ul className="ws-shw-rows">
                {show.clips!.map((clip) => (
                  <li key={clip.id} className="ws-shw-row">
                    <span className="ws-shw-row-mark"><Bookmark size={16} aria-hidden="true" /></span>
                    <div className="ws-shw-row-main">
                      <b>{clip.title}</b>
                      <small>{clockInZone(clip.at, show.houseZone, lang)} · {formatDuration(clip.seconds)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="ws-shw-muted">{t.noClips}</p>}
            <form className="ws-shw-inline-add" onSubmit={onAddClip}>
              <input className="ws-box" value={clipTitle} onChange={(e) => setClipTitle(e.target.value)} placeholder={t.markClip} aria-label={t.markClip} />
              <input className="ws-box ws-shw-clip-sec" type="number" min={5} max={600} value={clipSec} onChange={(e) => setClipSec(Number(e.target.value) || 45)} aria-label={t.sec} />
              <button type="submit" className="ws-quiet"><Plus size={16} aria-hidden="true" />{t.markClip}</button>
            </form>
          </section>
        </div>
      ) : null}

      {!compact && handover ? (
        <section className="ws-shw-sec">
          <h3>{t.handoverTitle}</h3>
          <p className="ws-shw-muted">
            {t.handedTo} <b>{handover.to ? whoName(handover.to) : t.unknown}</b> · {clockInZone(handover.at, show.houseZone, lang)}
            {handover.text ? ` · ${handover.text}` : ''}
          </p>
        </section>
      ) : null}

      {!compact ? (
        <section className="ws-shw-sec">
          <h3>{cmp ? `${t.compareTitle} ${cmp.count} ${t.showsWord}` : t.compareTitle}</h3>
          {cmp ? (
            <div className="ws-shw-compare">
              <div><span>{t.avgLength}</span><b>{cmp.avgLengthMin} {t.min}</b><small data-delta={cmp.lengthDeltaMin > 0 ? 'over' : undefined}>{deltaStr(cmp.lengthDeltaMin, ` ${t.min}`)}</small></div>
              <div><span>{t.avgPeak}</span><b>{formatWhole(cmp.avgPeak, lang)}</b><small>{deltaStr(cmp.peakDelta)}</small></div>
              <div><span>{t.avgGoal}</span><b>{cmp.avgGoalShare !== null ? `${cmp.avgGoalShare}%` : '—'}</b><small>{deltaStr(cmp.goalShareDelta, '%')}</small></div>
            </div>
          ) : (
            <p className="ws-shw-muted">{t.noPrior}</p>
          )}
        </section>
      ) : null}

      <section className="ws-shw-sec">
        <div className="ws-shw-sec-head">
          <h3>{t.learnedTitle}</h3>
          {!compact ? (
            <div className="ws-shw-sec-acts">
              <button type="button" className="ws-quiet" onClick={onAgentDraft}><Sparkles size={16} aria-hidden="true" />{t.agentDraft}</button>
              {!editing ? <button type="button" className="ws-quiet" onClick={startEdit}>{t.edit}</button> : null}
            </div>
          ) : null}
        </div>

        {editing ? (
          <div className="ws-shw-recap-edit">
            {([0, 1, 2] as const).map((idx) => (
              <label key={idx}>
                <span>{t.sentence} {idx + 1}</span>
                <textarea className="ws-box" rows={2} value={draft[idx]} onChange={(e) => {
                  const next: [string, string, string] = [...draft] as [string, string, string]
                  next[idx] = e.target.value
                  setDraft(next)
                }} />
              </label>
            ))}
            <div className="ws-shw-form-acts">
              <button type="button" className="ws-quiet" onClick={() => setEditing(false)}>{t.cancel}</button>
              <button type="button" className="ws-do" onClick={onSave}>{t.saveRecap}</button>
            </div>
          </div>
        ) : latest ? (
          <div className="ws-shw-learned">
            <ol>
              {latest.learned.map((line, i) => <li key={i}>{line}</li>)}
            </ol>
            <p className="ws-shw-muted">
              {latest.agent ? `${t.byAgent} · ${whoName(latest.by)}` : `${t.editedBy} ${whoName(latest.by)}`}
            </p>
          </div>
        ) : (
          <p className="ws-shw-muted">{t.noLog}</p>
        )}
      </section>
    </div>
  )
}
