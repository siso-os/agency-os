// uihub: siso:bos-settings-page
// The whole settings place: sections on the left, one calm column of settings on the right, search that narrows down to a
// single setting and walks you straight to it, each setting saving by itself with a status right beside it, and locked rows
// saying who can change them. Sections are data; any section can pass a custom node (such as <Appearance />).
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { isField, useListen } from '../hooks/page.ts'
import { useBrief, useTimer } from '../hooks/time.ts'
import { ChevronLeft, ChevronRight, Lock, Search, X } from 'lucide-react'
import { Input, fold } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Switch } from '../parts/switch.tsx'
import { SaveStatusMark, type SaveState } from './shared.tsx'
import './account.css'

export interface SettingOption {
  value: string
  label: string
}

export type SettingControl =
  | { kind: 'toggle'; value: boolean; onChange: (next: boolean) => void }
  | { kind: 'text'; value: string; placeholder?: string; onChange: (next: string) => void }
  | { kind: 'number'; value: number | null; min?: number; max?: number; unit?: string; onChange: (next: number | null) => void }
  | { kind: 'select'; value: string; options: readonly SettingOption[]; onChange: (next: string) => void }
  | { kind: 'node'; render: ReactNode }

export interface SettingItem {
  id: string
  label: string
  /** Optional short detail when a real state or rule needs stating. */
  note?: string
  /** Extra search words (synonyms, codes) matched silently. */
  keywords?: string[]
  control: SettingControl
  /** Inline save state shown right beside this setting. */
  saveState?: SaveState
  saveError?: string
  onRetrySave?: () => void
  /** When locked, explains plainly who can change it. */
  lockedBy?: string
}

export interface SettingsSection {
  id: string
  title: string
  note?: string
  icon?: ReactNode
  /** Optional nav group label. */
  group?: string
  /** Structured rows with search, autosave status, and lock handling. */
  items?: readonly SettingItem[]
  /** Any custom node (e.g., <Appearance />, <BusinessProfile />, <DangerZone />). */
  node?: ReactNode
  /** Optional keywords so search still finds a custom-node section. */
  keywords?: string[]
}

export interface SettingsPageProps extends BosCommon {
  title?: string
  sections: readonly SettingsSection[]
  /** Active section id (controlled). */
  activeId?: string
  /** Starting section id (uncontrolled). */
  defaultActiveId?: string
  onActiveChange?: (id: string) => void
  /** Initial search text (useful for deep links and demos). */
  defaultQuery?: string
}

interface SearchHit {
  sectionId: string
  sectionTitle: string
  itemId?: string
  label: string
  note?: string
  lockedBy?: string
}

function matchesQuery(q: string, ...parts: Array<string | undefined>): boolean {
  const needle = fold(q.trim())
  if (!needle) return true
  const hay = fold(parts.filter(Boolean).join(' '))
  return needle.split(/\s+/).every((word) => hay.includes(word))
}

export function SettingsPage({
  title,
  sections,
  activeId: controlledActive,
  defaultActiveId,
  onActiveChange,
  defaultQuery = '',
  status,
  why,
  onRetry,
  readOnly,
  className,
}: SettingsPageProps) {
  const t = useBosT()
  const searchId = useId()
  const navRef = useRef<HTMLElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState(defaultQuery)
  const [innerActive, setInnerActive] = useState<string>(defaultActiveId ?? sections[0]?.id ?? '')
  // Phone opens on the list of sections first unless a section was explicitly requested.
  const [phoneOpen, setPhoneOpen] = useState(Boolean(defaultActiveId || controlledActive || defaultQuery))
  const [highlightId, setHighlightId] = useBrief<string | null>(null, 2200), jump = useTimer()
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const activeId = controlledActive ?? innerActive
  const effectiveStatus = status && status !== 'ready' ? status : sections.length ? 'ready' : 'empty'

  const setActive = (id: string, targetItemId?: string) => {
    if (controlledActive === undefined) setInnerActive(id)
    onActiveChange?.(id)
    setPhoneOpen(true)
    if (targetItemId) {
      setHighlightId(targetItemId)
      jump.start(() => {
        const el = contentRef.current?.querySelector<HTMLElement>(`[data-setting-id="${targetItemId}"]`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        const focusable = el?.querySelector<HTMLElement>('button, input, select, textarea')
        focusable?.focus({ preventScroll: true })
      }, 40)
    }
  }

  useListen('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || isField(e.target)) return
    e.preventDefault()
    searchRef.current?.focus()
  })

  const trimmed = query.trim()
  const hits = useMemo<SearchHit[]>(() => {
    if (!trimmed) return []
    const out: SearchHit[] = []
    for (const sec of sections) {
      const secMatch = matchesQuery(trimmed, sec.title, sec.note, ...(sec.keywords ?? []))
      if (sec.items?.length) {
        let matchedItem = false
        for (const item of sec.items) {
          if (matchesQuery(trimmed, item.label, item.note, item.lockedBy, ...(item.keywords ?? []), sec.title)) {
            matchedItem = true
            out.push({
              sectionId: sec.id,
              sectionTitle: sec.title,
              itemId: item.id,
              label: item.label,
              note: item.note,
              lockedBy: item.lockedBy,
            })
          }
        }
        if (!matchedItem && secMatch) {
          out.push({ sectionId: sec.id, sectionTitle: sec.title, label: sec.title, note: sec.note })
        }
      } else if (secMatch) {
        out.push({ sectionId: sec.id, sectionTitle: sec.title, label: sec.title, note: sec.note })
      }
    }
    return out
  }, [sections, trimmed])

  const matchCountBySection = useMemo(() => {
    const map = new Map<string, number>()
    for (const hit of hits) map.set(hit.sectionId, (map.get(hit.sectionId) ?? 0) + 1)
    return map
  }, [hits])

  const current = sections.find((s) => s.id === activeId) ?? sections[0]

  const groupedSections = useMemo(() => {
    const groups: Array<{ label: string | null; list: SettingsSection[] }> = []
    for (const sec of sections) {
      const label = sec.group ?? null
      const prev = groups[groups.length - 1]
      if (prev && prev.label === label) prev.list.push(sec)
      else groups.push({ label, list: [sec] })
    }
    return groups
  }, [sections])

  const onNavKey = (e: KeyboardEvent<HTMLElement>) => {
    const buttons = [...(navRef.current?.querySelectorAll<HTMLButtonElement>('button[data-sec-btn]') ?? [])]
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = e.key === 'ArrowDown' ? idx + 1 : e.key === 'ArrowUp' ? idx - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : -1
    if (idx < 0 || !buttons[next]) return
    e.preventDefault()
    buttons[next]!.focus()
  }

  const commitText = (item: SettingItem, value: string) => {
    if (item.control.kind !== 'text') return
    if (value !== item.control.value) item.control.onChange(value)
    setDrafts((prev) => {
      const copy = { ...prev }
      delete copy[item.id]
      return copy
    })
  }

  const commitNumber = (item: SettingItem, raw: string) => {
    if (item.control.kind !== 'number') return
    const next = raw.trim() === '' ? null : Number(raw)
    if (next !== null && Number.isNaN(next)) return
    if (next !== item.control.value) item.control.onChange(next)
    setDrafts((prev) => {
      const copy = { ...prev }
      delete copy[item.id]
      return copy
    })
  }

  const renderControl = (item: SettingItem) => {
    const locked = Boolean(item.lockedBy) || Boolean(readOnly)
    const c = item.control
    if (c.kind === 'toggle') {
      return (
        <div className="bos-set-ctl">
          <span className="bos-set-toggle-word" aria-hidden="true">{c.value ? t('acctSet.on') : t('acctSet.off')}</span>
          <Switch checked={c.value} onCheckedChange={c.onChange} label={item.label} disabled={locked} />
        </div>
      )
    }
    if (c.kind === 'select') {
      return (
        <select
          className="bos-acct-select"
          value={c.value}
          disabled={locked}
          aria-label={item.label}
          onChange={(e) => c.onChange(e.target.value)}
        >
          {c.options.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      )
    }
    if (c.kind === 'number') {
      const shown = drafts[item.id] ?? (c.value == null ? '' : String(c.value))
      return (
        <div className="bos-set-num">
          <Input
            type="number"
            inputMode="numeric"
            value={shown}
            min={c.min}
            max={c.max}
            disabled={locked}
            aria-label={item.label}
            onChange={(e) => setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
            onBlur={() => commitNumber(item, shown)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur() } }}
          />
          {c.unit ? <span className="bos-muted">{c.unit}</span> : null}
        </div>
      )
    }
    if (c.kind === 'text') {
      const shown = drafts[item.id] ?? c.value
      return (
        <Input
          value={shown}
          placeholder={c.placeholder}
          disabled={locked}
          aria-label={item.label}
          onChange={(e) => setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
          onBlur={() => commitText(item, shown)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur() } }}
        />
      )
    }
    return <div className="bos-set-node">{c.render}</div>
  }

  return (
    <BosFrame status={effectiveStatus} why={why} onRetry={onRetry} label={t('acctSet.label')} height={520}>
      {() => (
        <div className={['bos bos-settings', className].filter(Boolean).join(' ')} data-phone-open={phoneOpen || undefined}>
          <aside className="bos-set-rail">
            <div className="bos-set-rail-head">
              <h1 className="bos-acct-h1">{title ?? t('acctSet.title')}</h1>
              {readOnly ? <span className="bos-chip" data-tone="quiet">{t('acctSet.readOnly')}</span> : null}
            </div>
            <div className="bos-set-search">
              <Search size={16} aria-hidden="true" />
              <input
                ref={searchRef}
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && query) setQuery('')
                  if (e.key === 'Enter' && hits[0]) {
                    setActive(hits[0].sectionId, hits[0].itemId)
                  }
                }}
                placeholder={t('acctSet.search')}
                aria-label={t('acctSet.search')}
              />
              {query ? (
                <button type="button" className="bos-set-clear" onClick={() => setQuery('')} aria-label={t('acctSet.clearSearch')}>
                  <X size={14} aria-hidden="true" />
                </button>
              ) : (
                <kbd aria-hidden="true">/</kbd>
              )}
            </div>

            {trimmed ? (
              <div className="bos-set-hits" aria-label={t('acctSet.results', { count: hits.length })}>
                <p className="bos-set-group-label">{t('acctSet.results', { count: hits.length })}</p>
                {hits.length ? (
                  <ul>
                    {hits.map((hit) => (
                      <li key={`${hit.sectionId}:${hit.itemId ?? ''}`}>
                        <button
                          type="button"
                          className="bos-set-hit"
                          onClick={() => setActive(hit.sectionId, hit.itemId)}
                        >
                          <span className="bos-set-hit-main">
                            <b><Trunc>{hit.label}</Trunc></b>
                            <small>{hit.sectionTitle}{hit.lockedBy ? ` · ${t('acctSet.lockedBy', { who: hit.lockedBy })}` : ''}</small>
                          </span>
                          <ChevronRight size={15} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="bos-set-empty">{t('acctSet.noMatch', { query: trimmed })}</p>
                )}
              </div>
            ) : (
              <nav ref={navRef} className="bos-set-nav" aria-label={t('acctSet.sections')} onKeyDown={onNavKey}>
                {groupedSections.map((group, gi) => (
                  <div key={group.label ?? `g-${gi}`} className="bos-set-group">
                    {group.label ? <p className="bos-set-group-label">{group.label}</p> : null}
                    <ul>
                      {group.list.map((sec) => {
                        const active = current?.id === sec.id
                        const count = matchCountBySection.get(sec.id)
                        return (
                          <li key={sec.id}>
                            <button
                              type="button"
                              data-sec-btn=""
                              className="bos-set-link"
                              aria-current={active ? 'page' : undefined}
                              onClick={() => setActive(sec.id)}
                            >
                              {sec.icon ? <span className="bos-set-icon" aria-hidden="true">{sec.icon}</span> : null}
                              <span className="bos-set-link-words">
                                <Trunc>{sec.title}</Trunc>
                                {sec.note ? <small className="bos-set-phone-note"><Trunc>{sec.note}</Trunc></small> : null}
                              </span>
                              {count ? <span className="bos-set-count">{count}</span> : null}
                              <ChevronRight className="bos-set-chev" size={16} aria-hidden="true" />
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </nav>
            )}
          </aside>

          <main ref={contentRef} className="bos-set-main">
            {current ? (
              <div className="bos-set-pane">
                <button type="button" className="bos-set-back" onClick={() => setPhoneOpen(false)}>
                  <ChevronLeft size={18} aria-hidden="true" />
                  <span>{t('acctSet.back')}</span>
                </button>
                <header className="bos-set-head">
                  <div>
                    <h2 className="bos-acct-h2">{current.title}</h2>
                    {current.note ? <p className="bos-acct-lead">{current.note}</p> : null}
                  </div>
                </header>

                {current.items?.length ? (
                  <div className="bos-set-rows">
                    {current.items.map((item) => {
                      const hit = Boolean(trimmed) && matchesQuery(trimmed, item.label, item.note, item.lockedBy, ...(item.keywords ?? []))
                      const ring = highlightId === item.id || hit
                      return (
                        <div
                          key={item.id}
                          className="bos-set-row"
                          data-setting-id={item.id}
                          data-highlight={ring || undefined}
                          data-locked={Boolean(item.lockedBy) || undefined}
                          data-stack={item.control.kind === 'node' || undefined}
                        >
                          <div className="bos-set-row-info">
                            <div className="bos-set-row-title">
                              <span className="bos-set-row-name">{item.label}</span>
                              {item.lockedBy ? (
                                <span className="bos-set-lock">
                                  <Lock size={12} aria-hidden="true" />
                                  <span>{t('acctSet.lockedBy', { who: item.lockedBy })}</span>
                                </span>
                              ) : null}
                              <SaveStatusMark state={item.saveState} error={item.saveError} onRetry={item.onRetrySave} />
                            </div>
                            {item.note ? <p className="bos-set-row-note">{item.note}</p> : null}
                          </div>
                          <div className="bos-set-row-ctl">{renderControl(item)}</div>
                        </div>
                      )
                    })}
                  </div>
                ) : null}

                {current.node ? <div className="bos-set-custom">{current.node}</div> : null}
              </div>
            ) : null}
          </main>
        </div>
      )}
    </BosFrame>
  )
}
