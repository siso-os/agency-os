// origin: siso build. The company overview (#company) for owners: the drawn building on top, then every department as one calm row for Monday morning.
import { ChevronRight, Layers, Settings2 } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { Building } from '../base/art.tsx'
import { useHouse, useMe } from '../base/box.ts'
import { asksAgain } from '../asks-late.ts'
import { heldBack, useQuietSince } from '../base/reading.ts'
import { Unread } from '../base/reading.tsx'
import { useNeeds } from '../modules.tsx'
import { isWhole } from '../needs.ts'
import { DoLink } from '../base/do.tsx'
import { TONE } from '../base/glyph.tsx'
import { Marked } from '../base/marked.tsx'
import { Nothing } from '../base/nothing.tsx'
import { count, go, to } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { companyPulse } from './engine.ts'
import { writeDeptPref } from './prefs.ts'
import { toBuildingRoom, useAllDeptData } from './stats.ts'
import { useDeptT } from './words.ts'
import './departments.css'

export default function CompanyPage() {
  const t = useDeptT()
  const house = useHouse()
  const me = useMe()
  const all = useAllDeptData()
  const needs = useNeeds(), since = useQuietSince()

  if (!isOwner(me)) {
    return (
      <div className="dp-page">
        <div className="dp-inner">
          <Nothing scene="locked" title={t.ownersOnly}>
            <Button onClick={() => go('home')}>{t.backHome}</Button>
          </Nothing>
        </div>
      </div>
    )
  }

  if (!all.length) {
    return (
      <div className="dp-page">
        <div className="dp-inner">
          <Nothing scene="team-table" title={t.emptyTitle} line={t.emptyLine}>
            <Button onClick={() => go('settings', 'departments')}>{t.setUp}</Button>
          </Nothing>
        </div>
      </div>
    )
  }

  const pulse = companyPulse(all.map((one) => one.stats))
  const rooms = all.map((one) => toBuildingRoom(one, t))
  const openDept = (id: string) => {
    writeDeptPref(house.name, me.id, id)
    go('dept', id)
  }

  return (
    <div className="dp-page">
      <div className="dp-inner">
        <header className="dp-top">
          <div className="dp-top-lead">
            <div className="dp-top-figure">
              <strong>{heldBack(String(pulse.totalOnNow), since).is === 'read' ? pulse.totalOnNow : '—'}</strong>
              <span>{t.onNow} · {count(pulse.totalDepts, t.deptsCount)}</span>
            </div>
            <p className="dp-top-line" data-needs={pulse.issueCount > 0 || undefined}>
              {pulse.issueCount > 0
                ? `${pulse.totalWaiting} ${t.waiting.toLowerCase()} · ${pulse.totalLate} ${t.late.toLowerCase()}`
                : isWhole(needs, since) ? t.allCalm : <Unread since={since} onAgain={asksAgain} />}
            </p>
          </div>
          <DoLink icon={<Settings2 aria-hidden="true" />} label={t.arrange} href={to('settings', 'departments')} />
        </header>

        <section className="dp-building-slot" aria-label={t.buildingLabel}>
          <Building rooms={rooms} label={t.buildingLabel} onOpen={(room) => openDept(room.id)} />
        </section>

        <ul className="dp-list" aria-label={t.departments}>
          {all.map(({ stats, head }) => (
            <li key={stats.dept.id}>
              <a
                className="dp-row"
                href={to('dept', stats.dept.id)}
                onClick={() => writeDeptPref(house.name, me.id, stats.dept.id)}
              >
                <div className="dp-row-main">
                  <span className="dp-row-mark" style={TONE[stats.dept.tone]} aria-hidden="true">
                    <Marked id={stats.dept.mark} icon={<Layers size={20} />} size={22} />
                  </span>
                  <div className="dp-row-text">
                    <b>{stats.dept.name}</b>
                    <small>{stats.dept.line || count(stats.members, t.members)}</small>
                  </div>
                </div>
                <div className="dp-row-head">
                  {head ? <><Who person={head} size={26} /><span>{head.name}</span></> : <span>{t.noHead}</span>}
                </div>
                <div className="dp-row-fig">
                  <strong>{heldBack(stats.figure, since).is === 'read' ? stats.figure : '—'}</strong>
                  {stats.figureDelta
                    ? <small data-trend={stats.figureDelta.trend}>{stats.figureDelta.text} {t.vsLastWeek}</small>
                    : <small>{stats.figureLabel || '—'}</small>}
                </div>
                <div className="dp-row-num" data-late={stats.waiting >= 3 || undefined}>
                  <b>{stats.waiting}</b>
                  <small>{t.waiting}</small>
                </div>
                <div className="dp-row-num">
                  <b>{stats.onNow}</b>
                  <small>{t.onNow}</small>
                </div>
                <div className="dp-row-issue" data-needs={stats.state === 'needs' || !stats.hasHead || undefined}>
                  {stats.issue ?? t.quietDept}
                </div>
                <span className="dp-row-go" aria-hidden="true"><ChevronRight /></span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
