// uihub: siso:bos-directory
// Everyone in the business: a "Who is in today" Face-cluster strip that doubles as a presence filter, search across
// name/role/team/place, team and place filters, a Faces grid / Table switch (SegmentedControl + DataTable), and useWindow
// so thousands of people scroll smoothly without loading the DOM.
import { useMemo, useState } from 'react'
import { Building2, Clock3, MapPin, MessageSquare, X } from 'lucide-react'
import { Button, DataTable, SearchInput, SegmentedControl, formatNumber, type Column } from '@siso-blocks/ui'
import { Face, Scene } from '../art/index.ts'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { localClockIn, type PersonPresence, type PersonRef } from './model.ts'
import { PresenceLabel } from './profile-page.tsx'
import './profile.css'

export interface DirectoryProps extends BosCommon {
  people: PersonRef[]
  /** Fixed reference time for deterministic local clock readouts. */
  now?: Date
  /** Default view mode. */
  defaultView?: 'grid' | 'table'
  /** Called when a person card or row is opened. */
  onOpen?: (person: PersonRef) => void
  /** Called when Message is triggered from a card. */
  onMessage?: (person: PersonRef) => void
  /** Optional title for the directory header. */
  title?: string
}

export function Directory({ people, now: nowProp, defaultView = 'grid', onOpen, onMessage, title, status, why, onRetry, readOnly, className }: DirectoryProps) {
  const t = useBosT()
  const now = useMemo(() => nowProp ?? new Date(), [nowProp])
  const [query, setQuery] = useState('')
  const [teamFilter, setTeamFilter] = useState<string>('__all__')
  const [placeFilter, setPlaceFilter] = useState<string>('__all__')
  const [presenceFilter, setPresenceFilter] = useState<'all' | PersonPresence>('all')
  const [view, setView] = useState<'grid' | 'table'>(defaultView)

  const teams = useMemo(() => [...new Set(people.map((p) => p.team).filter((v): v is string => Boolean(v)))].sort(), [people])
  const places = useMemo(() => [...new Set(people.map((p) => p.place).filter((v): v is string => Boolean(v)))].sort(), [people])

  const counts = useMemo(() => {
    const out = { online: 0, away: 0, off: 0 }
    for (const p of people) {
      if (p.presence === 'online') out.online++
      else if (p.presence === 'away') out.away++
      else if (p.presence === 'off') out.off++
    }
    return out
  }, [people])

  // What nobody here has said is not shown as a dash on every card, nor as a filter of zeros.
  const tells = useMemo(() => ({ presence: people.some((p) => p.presence), team: people.some((p) => p.team), place: people.some((p) => p.place), now: people.some((p) => p.now) }), [people])
  const inToday = useMemo(() => people.filter((p) => p.presence === 'online'), [people])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return people.filter((p) => {
      if (presenceFilter !== 'all' && p.presence !== presenceFilter) return false
      if (teamFilter !== '__all__' && p.team !== teamFilter) return false
      if (placeFilter !== '__all__' && p.place !== placeFilter) return false
      if (!q) return true
      return [p.name, p.role, p.team, p.place, p.now].some((field) => field?.toLowerCase().includes(q))
    })
  }, [people, query, teamFilter, placeFilter, presenceFilter])

  const win = useWindow(filtered, 18)
  const hasFilters = Boolean(query.trim()) || teamFilter !== '__all__' || placeFilter !== '__all__' || presenceFilter !== 'all'
  const clearFilters = () => { setQuery(''); setTeamFilter('__all__'); setPlaceFilter('__all__'); setPresenceFilter('all') }

  const columns = useMemo(() => ([
    {
      id: 'name',
      header: t('dir.colPerson'),
      sortable: true,
      value: (p) => p.name,
      cell: (p) => (
        <span className="bos-dir-tperson">
          <Face name={p.name} src={p.avatar} size={32} />
          <span className="bos-dir-ttext">
            <Trunc className="bos-dir-tname">{p.name}</Trunc>
            <Trunc className="bos-dir-trole">{p.role}</Trunc>
          </span>
        </span>
      ),
    },
    { id: 'team', header: t('dir.colTeam'), sortable: true, value: (p) => p.team ?? '', cell: (p) => p.team ? <Trunc>{p.team}</Trunc> : t('prof.unknown'), phone: 'sub' },
    { id: 'place', header: t('dir.colPlace'), sortable: true, value: (p) => p.place ?? '', priority: 2, cell: (p) => p.place ? <Trunc>{p.place}</Trunc> : t('prof.unknown'), phone: 'sub' },
    {
      id: 'clock',
      header: t('dir.colTime'),
      priority: 2,
      value: (p) => localClockIn(p.timeZone, now)?.clock ?? '',
      cell: (p) => {
        const c = localClockIn(p.timeZone, now)
        return c ? <span className="bos-num">{c.clock}</span> : t('prof.unknown')
      },
    },
    {
      id: 'presence',
      header: t('dir.colState'),
      sortable: true,
      value: (p) => p.presence ?? 'z',
      phone: 'end',
      cell: (p) => p.presence ? <PresenceLabel presence={p.presence} /> : t('prof.unknown'),
    },
    { id: 'now', header: t('dir.colNow'), priority: 3, value: (p) => p.now ?? '', cell: (p) => p.now ? <Trunc>{p.now}</Trunc> : t('prof.unknown') },
  ] satisfies Column<PersonRef>[] as Column<PersonRef>[]).filter((column) => tells[column.id as keyof typeof tells] !== false), [t, now, tells])

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('dir.label')} height={460}>
      {() => (
        <section className={['bos bos-dir', className].filter(Boolean).join(' ')} aria-label={title ?? t('dir.title')}>
          <header className="bos-dir-head">
            <div className="bos-dir-head-top">
              <div className="bos-dir-titles">
                <h1 className="bos-dir-title">{title ?? t('dir.title')}</h1>
                <span className="bos-dir-count">{t('dir.count', { count: formatNumber(people.length) })}</span>
              </div>
              <SegmentedControl
                label={t('dir.view')}
                value={view}
                onValueChange={(val) => setView(val as 'grid' | 'table')}
                options={[
                  { value: 'grid', label: t('dir.grid') },
                  { value: 'table', label: t('dir.table') },
                ]}
              />
            </div>

            {tells.presence ? (
              <div className="bos-dir-today" role="group" aria-label={t('dir.inToday')}>
                <div className="bos-dir-today-lead">
                  <span className="bos-dir-today-label">{t('dir.inToday')}</span>
                  {inToday.length ? (
                    <div className="bos-dir-stack" aria-hidden="true">
                      {inToday.slice(0, 6).map((p) => (
                        <span key={p.id} className="bos-dir-stack-item"><Face name={p.name} src={p.avatar} size={28} /></span>
                      ))}
                      {inToday.length > 6 ? <span className="bos-dir-stack-more">+{formatNumber(inToday.length - 6)}</span> : null}
                    </div>
                  ) : null}
                </div>
                <div className="bos-dir-presence-pills">
                  <button type="button" className="bos-dir-pill" aria-pressed={presenceFilter === 'all'} onClick={() => setPresenceFilter('all')}>
                    {t('dir.all')} <span>{formatNumber(people.length)}</span>
                  </button>
                  <button type="button" className="bos-dir-pill" data-tone="online" aria-pressed={presenceFilter === 'online'} onClick={() => setPresenceFilter(presenceFilter === 'online' ? 'all' : 'online')}>
                    <span className="bos-p-dot" aria-hidden="true" />{t('prof.online')} <span>{formatNumber(counts.online)}</span>
                  </button>
                  <button type="button" className="bos-dir-pill" data-tone="away" aria-pressed={presenceFilter === 'away'} onClick={() => setPresenceFilter(presenceFilter === 'away' ? 'all' : 'away')}>
                    <span className="bos-p-dot" aria-hidden="true" />{t('prof.away')} <span>{formatNumber(counts.away)}</span>
                  </button>
                  <button type="button" className="bos-dir-pill" aria-pressed={presenceFilter === 'off'} onClick={() => setPresenceFilter(presenceFilter === 'off' ? 'all' : 'off')}>
                    <span className="bos-p-dot" aria-hidden="true" />{t('prof.off')} <span>{formatNumber(counts.off)}</span>
                  </button>
                </div>
              </div>
            ) : null}

            <div className="bos-dir-controls">
              <div className="bos-dir-search">
                <SearchInput
                  value={query}
                  onValueChange={setQuery}
                  placeholder={t('dir.search')}
                  label={t('dir.search')}
                  slashFocus={false}
                />
              </div>

              {teams.length > 1 ? (
                <label className="bos-dir-select">
                  <Building2 size={14} aria-hidden="true" />
                  <select aria-label={t('dir.colTeam')} value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
                    <option value="__all__">{t('dir.allTeams')}</option>
                    {teams.map((tm) => <option key={tm} value={tm}>{tm}</option>)}
                  </select>
                </label>
              ) : null}

              {places.length > 1 ? (
                <label className="bos-dir-select">
                  <MapPin size={14} aria-hidden="true" />
                  <select aria-label={t('dir.colPlace')} value={placeFilter} onChange={(e) => setPlaceFilter(e.target.value)}>
                    <option value="__all__">{t('dir.allPlaces')}</option>
                    {places.map((pl) => <option key={pl} value={pl}>{pl}</option>)}
                  </select>
                </label>
              ) : null}

              {hasFilters ? (
                <Button size="sm" variant="ghost" onClick={clearFilters}>
                  <X aria-hidden="true" />{t('dir.clear')}
                </Button>
              ) : null}
            </div>
          </header>

          {!filtered.length ? (
            <div className="bos-dir-empty">
              <Scene name="search" width={140} />
              <p>{hasFilters ? t('dir.noMatch') : t('dir.empty')}</p>
              {hasFilters ? <Button size="sm" variant="outline" onClick={clearFilters}>{t('dir.clear')}</Button> : null}
            </div>
          ) : view === 'table' ? (
            <div className="bos-dir-table-wrap">
              <DataTable phoneSort="list"
                rows={win.shown}
                columns={columns}
                rowKey={(p) => p.id}
                label={t('dir.label')}
                pageSize={50}
                onOpen={!readOnly && onOpen ? (p) => onOpen(p) : undefined}
              />
              {win.hasMore ? <div className="bos-dir-more"><MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /></div> : null}
            </div>
          ) : (
            <div className="bos-dir-grid-wrap">
              <ul className="bos-dir-grid">
                {win.shown.map((p) => {
                  const clock = localClockIn(p.timeZone, now)
                  const openHandler = !readOnly && (onOpen || p.onOpen) ? () => (onOpen ? onOpen(p) : p.onOpen?.()) : undefined
                  const messageHandler = !readOnly && (onMessage || p.onMessage) ? () => (onMessage ? onMessage(p) : p.onMessage?.()) : undefined
                  return (
                    <li key={p.id} className="bos-dir-card" data-openable={openHandler ? '' : undefined}>
                      {openHandler ? (
                        <button type="button" className="bos-dir-card-hit" onClick={openHandler} aria-label={p.name} />
                      ) : null}
                      <div className="bos-dir-card-top">
                        <Face name={p.name} src={p.avatar} size={46} />
                        {p.presence ? <PresenceLabel presence={p.presence} /> : null}
                      </div>
                      <div className="bos-dir-card-who">
                        <Trunc className="bos-dir-card-name">{p.name}</Trunc>
                        <Trunc className="bos-dir-card-role">{p.role}</Trunc>
                      </div>
                      <div className="bos-dir-card-meta">
                        {p.team ? <span dir="auto"><Building2 size={13} aria-hidden="true" /><Trunc>{p.team}</Trunc></span> : null}
                        {p.place ? <span dir="auto"><MapPin size={13} aria-hidden="true" /><Trunc>{p.place}</Trunc></span> : null}
                        {clock ? <span className="bos-num"><Clock3 size={13} aria-hidden="true" />{clock.clock}</span> : null}
                      </div>
                      {p.now ? <p className="bos-dir-card-now" dir="auto"><Trunc>{p.now}</Trunc></p> : null}
                      {messageHandler ? (
                        <div className="bos-dir-card-foot">
                          <Button size="sm" variant="ghost" className="bos-dir-msg" onClick={(e) => { e.stopPropagation(); messageHandler() }}>
                            <MessageSquare size={14} aria-hidden="true" />
                            <span>{t('prof.message')}</span>
                          </Button>
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
              {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
            </div>
          )}
        </section>
      )}
    </BosFrame>
  )
}
