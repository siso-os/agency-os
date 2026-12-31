// origin: siso build. One department's home (#dept/<id>): larger room cover, quiet-when-empty sections ordered for the head's first five seconds.
import { use } from 'react'
import { AlertCircle, ArrowLeft, ArrowRight, Award, Check, Clock, Layers, Target, TrendingUp, Users, X } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { DeptRoom } from '../base/art.tsx'
import { useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import { heldBack, useQuietSince } from '../base/reading.ts'
import { Readable } from '../base/reading.tsx'
import { First } from '../home/first.tsx'
import { Marked } from '../base/marked.tsx'
import { NotHere } from '../base/nothing.tsx'
import { clock, to, when } from '../base/words.ts'
import { useLive } from '../live/live.ts'
import { ModulesContext, useHas } from '../modules.tsx'
import { isOwner } from '../base/line.ts'
import { standingOf } from '../numbers/goals.ts'
import { markSays } from '../wins/marks.ts'
import { activeHomeCards } from './engine.ts'
import { writeDeptPref } from './prefs.ts'
import { asRoomId, useAllDeptData } from './stats.ts'
import { useDeptT } from './words.ts'
import './departments.css'

/** Minimal inline trend line for real weekly figures — no external chart library. */
function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null
  const w = 180
  const h = 44
  const pad = 6
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => ({
    x: pad + (i / (values.length - 1)) * (w - pad * 2),
    y: h - pad - ((v - min) / span) * (h - pad * 2),
  }))
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  const area = `${line} L${pts.at(-1)!.x.toFixed(1)} ${h - pad} L${pts[0]!.x.toFixed(1)} ${h - pad} Z`
  const last = pts.at(-1)!
  return (
    <svg className="dp-spark" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <path d={area} className="dp-spark-fill" />
      <path d={line} className="dp-spark-line" />
      <circle cx={last.x} cy={last.y} r="3.5" className="dp-spark-dot" />
    </svg>
  )
}

export default function DeptPage({ path: [id] }: { path: string[] }) {
  const t = useDeptT()
  const box = useBox()
  const house = useHouse()
  const me = useMe()
  const people = usePeople()
  const live = useLive()
  const modules = use(ModulesContext), has = useHas()
  const all = useAllDeptData()
  const since = useQuietSince(), sure = (figure: string) => (heldBack(figure, since).is === 'read' ? figure : '—')
  const data = all.find((one) => one.stats.dept.id === id) ?? (!id ? all[0] : undefined)

  if (!data) {
    // Without a name in the address and with no department yet, the page is here and waits for one.
    return (
      <div data-asks-first={id ? undefined : true} style={{ display: 'contents' }}>
        <NotHere
          title={t.missing}
          line={t.missingLine}
          back={[isOwner(me) ? 'company' : 'home']}
          backLabel={isOwner(me) ? t.backCompany : t.backHome}
        />
      </div>
    )
  }

  const { stats, head, onNowEntries, comingNext, asks, late, goals, wins, figureHref, figureLastWeek, figureSeries } = data
  const { dept } = stats
  const allowed = new Set(modules.map((one) => one.id))
  const cards = new Set(activeHomeCards(dept, allowed, live.spots.length > 0 || onNowEntries.length > 0 || comingNext.length > 0))
  const owner = isOwner(me)

  const showOn = cards.has('on') && (onNowEntries.length > 0 || comingNext.length > 0)
  const showAsks = cards.has('asks') && asks.length > 0
  const showLate = cards.has('late') && late.length > 0
  const showFigure = cards.has('figure') && stats.figure !== '—'
  const showGoals = cards.has('goals') && goals.length > 0
  const showWins = cards.has('wins') && wins.length > 0
  const allQuiet = !asks.length && !late.length && !goals.length && !wins.length

  const hasUrgent = showAsks || showLate
  const hasBottom = showGoals || showWins

  return (
    <div className="dp-page">
      <div className="dp-inner">
        {data.members.some((one) => one.id === me.id) ? <Readable><First /></Readable> : null}
        <header className="dp-dept-hero" style={TONE[dept.tone]}>
          <div className="dp-dept-hero-main">
            <div className="dp-dept-id">
              <span className="dp-dept-mark" aria-hidden="true">
                <Marked id={dept.mark} icon={<Layers size={24} />} size={26} />
              </span>
              <div>
                <h1>{dept.name}</h1>
                {dept.line ? <p>{dept.line}</p> : null}
              </div>
            </div>
            <div className="dp-dept-meta">
              {head ? (
                <a className="dp-dept-head" href={to('people', head.id)}>
                  <Who person={head} size={26} />
                  <span>{head.name}</span>
                </a>
              ) : null}
              {stats.figure !== '—' ? (
                <span className="dp-dept-stat"><strong>{sure(stats.figure)}</strong><span>{stats.figureLabel || ''}</span></span>
              ) : null}
              <span className="dp-dept-stat"><strong>{sure(String(stats.onNow))}</strong><span>{t.onNow.toLowerCase()}</span></span>
              {owner && has('company') ? (
                <a
                  className="dp-dept-back"
                  href={to('company')}
                  onClick={() => writeDeptPref(house.name, me.id, '')}
                >
                  <ArrowLeft size={16} aria-hidden="true" />{t.wholeCompany}
                </a>
              ) : null}
            </div>
          </div>
          <div className="dp-dept-room" aria-hidden="true">
            <DeptRoom
              room={asRoomId(dept.room)}
              people={Math.max(0, Math.min(4, stats.onNow || (stats.members > 0 ? 1 : 0)))}
              state={stats.state}
            />
          </div>
        </header>

        {allQuiet ? <p className="dp-quiet-line">{t.quietAll}</p> : null}

        {/* 1. Who is on now & coming next  +  2. What waits  +  3. What is late */}
        {(showOn || hasUrgent) ? (
          <div className={showOn && hasUrgent ? 'dp-band-two' : 'dp-band-one'}>
            {showOn ? (
              <section className="dp-section" aria-labelledby="dp-on">
                <div className="dp-section-head">
                  <h2 id="dp-on"><Users size={16} aria-hidden="true" />{t.whoOn}<small>{onNowEntries.length}</small></h2>
                  {has('rota') ? <a className="ws-quiet" href={to('rota')}>{t.open}<ArrowRight size={14} aria-hidden="true" /></a> : null}
                </div>
                {onNowEntries.length ? (
                  <ul className="dp-section-list">
                    {onNowEntries.slice(0, 6).map(({ person, kind }) => (
                      <li key={person.id}>
                        <a href={to('people', person.id)}>
                          <Who person={person} size={34} />
                          <span className="dp-item-text">
                            <b>{person.name}</b>
                            <small>{kind === 'shift' ? t.onShift : kind === 'both' ? `${t.onShift} · ${t.onlineNow}` : person.role || t.onlineNow}</small>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {comingNext.length ? (
                  <div className="dp-next-wrap">
                    <h3 className="dp-subhead"><Clock size={14} aria-hidden="true" />{t.comingNext}</h3>
                    <ul className="dp-next-list">
                      {comingNext.slice(0, 3).map(({ duty, person, start, place }) => {
                        const body = <><Who person={person} size={26} /><span className="dp-item-text"><b>{person.name}</b>{place ? <small>{place}</small> : null}</span><time className="dp-next-time">{clock(start)}</time></>
                        return <li key={duty.id}>{has('rota') ? <a href={to('rota')}>{body}</a> : <div>{body}</div>}</li>
                      })}
                    </ul>
                  </div>
                ) : null}
              </section>
            ) : null}

            {hasUrgent ? (
              <div className="dp-urgent-stack">
                {showAsks ? (
                  <section className="dp-section" aria-labelledby="dp-asks">
                    <div className="dp-section-head">
                      <h2 id="dp-asks"><Check size={16} aria-hidden="true" />{t.cardAsks}<small>{asks.length}</small></h2>
                    </div>
                    <ul className="dp-section-list">
                      {asks.slice(0, 6).map((ask) => {
                        const by = ask.by ? people.get(ask.by) : undefined
                        return (
                          <li key={ask.id}>
                            <a href={ask.href}>
                              {by ? <Who person={by} size={32} /> : <span className="dp-ask-icon" aria-hidden="true">{ask.icon}</span>}
                              <span className="dp-item-text">
                                <b>{ask.title}</b>
                                {ask.line ? <small>{ask.line}</small> : null}
                              </span>
                            </a>
                            {ask.no ? <button type="button" className="ws-quiet" aria-label={ask.no.label} onClick={ask.no.run}><X size={16} aria-hidden="true" /></button> : null}
                            {ask.yes ? <Button size="sm" variant="outline" onClick={ask.yes.run}>{ask.yes.label}</Button> : null}
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                ) : null}

                {showLate ? (
                  <section className="dp-section" aria-labelledby="dp-late">
                    <div className="dp-section-head">
                      <h2 id="dp-late"><AlertCircle size={16} aria-hidden="true" />{t.cardLate}<small data-late="">{late.length}</small></h2>
                    </div>
                    <ul className="dp-section-list">
                      {late.slice(0, 6).map(({ table, row, daysLate }) => (
                        <li key={row.id}>
                          <a href={to('tables', table.id, 'row', row.id)}>
                            <span className="dp-item-text">
                              <b>{rowName(box, row.id) || table.name}</b>
                              <small>{table.name}</small>
                            </span>
                            <span className="dp-late-pill">{daysLate}d</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* 4. This week's figure against last week */}
        {showFigure ? (
          <section className="dp-figure-band" aria-labelledby="dp-fig" style={TONE[dept.tone]}>
            <div className="dp-figure-copy">
              <div className="dp-figure-head">
                <h2 id="dp-fig"><TrendingUp size={16} aria-hidden="true" />{stats.figureLabel || t.cardFigure}</h2>
                {figureHref ? <a className="ws-quiet" href={figureHref}>{t.open}<ArrowRight size={14} aria-hidden="true" /></a> : null}
              </div>
              <div className="dp-figure-nums">
                <strong>{sure(stats.figure)}</strong>
                <span>{t.thisWeek.toLowerCase()}</span>
                {figureLastWeek ? <span className="dp-fig-prev">{figureLastWeek} {t.lastWeek}</span> : null}
                {stats.figureDelta ? <small data-trend={stats.figureDelta.trend}>{stats.figureDelta.text}</small> : null}
              </div>
            </div>
            {figureSeries ? <Sparkline values={figureSeries} label={stats.figureLabel || t.cardFigure} /> : null}
          </section>
        ) : null}

        {/* 5. Goals & 6. Wins */}
        {hasBottom ? (
          <div className={showGoals && showWins ? 'dp-band-two' : 'dp-band-one'}>
            {showGoals ? (
              <section className="dp-section" aria-labelledby="dp-goals">
                <div className="dp-section-head">
                  <h2 id="dp-goals"><Target size={16} aria-hidden="true" />{t.goals}<small>{goals.length}</small></h2>
                  {has('numbers') ? <a className="ws-quiet" href={to('numbers')}>{t.open}<ArrowRight size={14} aria-hidden="true" /></a> : null}
                </div>
                <ul className="dp-section-list">
                  {goals.slice(0, 4).map((goal) => {
                    const st = standingOf(box, goal)
                    const pct = st ? Math.round(Math.max(0, Math.min(1, st.share)) * 100) : 0
                    const body = (
                      <span className="dp-goal-row">
                        <span className="dp-goal-top">
                          <b>{goal.name}</b>
                          <span>{st ? `${st.unit.whole(st.value)} / ${st.unit.whole(goal.to)}` : '—'}</span>
                        </span>
                        {st ? (
                          <span className="dp-goal-track" style={TONE[dept.tone]} aria-hidden="true">
                            <span className="dp-goal-fill" style={{ inlineSize: `${pct}%` }} />
                          </span>
                        ) : null}
                      </span>
                    )
                    return <li key={goal.id}>{has('numbers') ? <a href={to('numbers', 'goal', goal.id)}>{body}</a> : <div>{body}</div>}</li>
                  })}
                </ul>
              </section>
            ) : null}

            {showWins ? (
              <section className="dp-section" aria-labelledby="dp-wins">
                <div className="dp-section-head">
                  <h2 id="dp-wins"><Award size={16} aria-hidden="true" />{t.wins}<small>{wins.length}</small></h2>
                  {has('wins') ? <a className="ws-quiet" href={to('wins')}>{t.open}<ArrowRight size={14} aria-hidden="true" /></a> : null}
                </div>
                <ul className="dp-section-list">
                  {wins.slice(0, 5).map((win) => {
                    const firstTo = people.get(win.to[0] ?? '')
                    const body = (
                      <>
                        {firstTo ? <Who person={firstTo} size={32} /> : null}
                        <span className="dp-item-text">
                          <b>{win.words || markSays(win.mark, house.lang)}</b>
                          <small>{firstTo?.name ? `${firstTo.name} · ` : ''}{when(win.at)}</small>
                        </span>
                      </>
                    )
                    return <li key={win.id}>{has('wins') ? <a href={to('wins', 'at', win.id)}>{body}</a> : <div>{body}</div>}</li>
                  })}
                </ul>
              </section>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
