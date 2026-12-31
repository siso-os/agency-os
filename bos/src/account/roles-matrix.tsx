// uihub: siso:bos-roles-matrix
// Who can do what: roles across, abilities grouped down, full arrow-key grid navigation, see it as one person would
// (highlighting effective abilities and which role grants each), and inspect exact changes before saving.
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Check, Lock, Minus } from 'lucide-react'
import { SaveBar, formatNumber } from '@siso-blocks/ui'
import { Face } from '../art/face.tsx'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './account.css'

export interface RoleColumn {
  id: string
  name: string
  /** True for immutable roles such as Owner. */
  locked?: boolean
}

export interface AbilityItem {
  id: string
  group: string
  label: string
  /** Immutable ability that cannot be toggled off. */
  locked?: boolean
}

export interface MatrixPerson {
  id: string
  name: string
  roleIds: readonly string[]
  avatar?: string
}

export type RoleGrants = Record<string, Record<string, boolean>>

/** Return capabilities the target holds or would receive that the caller lacks (empty = allowed). */
export function missingCapabilities(
  callerCaps: ReadonlySet<string> | readonly string[],
  targetCaps: ReadonlySet<string> | readonly string[],
): string[] {
  const held = callerCaps instanceof Set ? callerCaps : new Set(callerCaps)
  const out: string[] = []
  for (const cap of targetCaps) {
    if (!held.has(cap)) out.push(cap)
  }
  return out
}

/** Strict capability-key check against the canonical catalog (never matches role display names). */
export function isCapabilityKey(key: string, abilities: readonly AbilityItem[]): boolean {
  return abilities.some((a) => a.id === key)
}

/** Return any unknown, misspelt or retired capability keys found in a RoleGrants write payload. */
export function validateRoleGrantsWrite(next: RoleGrants, abilities: readonly AbilityItem[]): string[] {
  const known = new Set(abilities.map((a) => a.id))
  const unknown = new Set<string>()
  for (const roleMap of Object.values(next)) {
    for (const key of Object.keys(roleMap)) {
      if (!known.has(key)) unknown.add(key)
    }
  }
  return [...unknown].sort()
}

export interface RolesMatrixProps extends BosCommon {
  roles: readonly RoleColumn[]
  abilities: readonly AbilityItem[]
  /** Initial granted map: grants[roleId][abilityId] = true/false. */
  grants: RoleGrants
  /** Optional people so an admin can inspect effective access as one person. */
  people?: readonly MatrixPerson[]
  /** Fired with the full updated map when the user saves. */
  onSave?: (next: RoleGrants, changes: Array<{ roleId: string; abilityId: string; granted: boolean }>) => void | Promise<void>
}

export function RolesMatrix({
  roles,
  abilities,
  grants,
  people = [],
  onSave,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: RolesMatrixProps) {
  const t = useBosT()
  const gridRef = useRef<HTMLTableElement>(null)
  const [draft, setDraft] = useState<RoleGrants>(grants)
  const [seeAsId, setSeeAsId] = useState<string>('')
  const [showDiff, setShowDiff] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  const effectiveStatus = status && status !== 'ready' ? status : roles.length && abilities.length ? 'ready' : 'empty'

  const groups = useMemo(() => {
    const out: Array<{ name: string; items: AbilityItem[] }> = []
    for (const a of abilities) {
      const last = out[out.length - 1]
      if (last && last.name === a.group) last.items.push(a)
      else out.push({ name: a.group, items: [a] })
    }
    return out
  }, [abilities])

  const hasGrant = (map: RoleGrants, roleId: string, abilityId: string) => Boolean(map[roleId]?.[abilityId])

  const changes = useMemo(() => {
    const list: Array<{ roleId: string; roleName: string; abilityId: string; abilityLabel: string; granted: boolean }> = []
    for (const role of roles) {
      for (const ab of abilities) {
        const before = hasGrant(grants, role.id, ab.id)
        const after = hasGrant(draft, role.id, ab.id)
        if (before !== after) {
          list.push({ roleId: role.id, roleName: role.name, abilityId: ab.id, abilityLabel: ab.label, granted: after })
        }
      }
    }
    return list
  }, [abilities, draft, grants, roles])

  const seeAs = people.find((p) => p.id === seeAsId) ?? null

  const toggleCell = (role: RoleColumn, ab: AbilityItem) => {
    if (readOnly || role.locked || ab.locked) return
    setSaveState('idle')
    setDraft((prev) => {
      const nextVal = !hasGrant(prev, role.id, ab.id)
      return {
        ...prev,
        [role.id]: { ...(prev[role.id] ?? {}), [ab.id]: nextVal },
      }
    })
  }

  const toggleGroup = (role: RoleColumn, items: AbilityItem[]) => {
    if (readOnly || role.locked) return
    const editable = items.filter((a) => !a.locked)
    if (!editable.length) return
    const allOn = editable.every((a) => hasGrant(draft, role.id, a.id))
    setSaveState('idle')
    setDraft((prev) => {
      const nextRole = { ...(prev[role.id] ?? {}) }
      for (const a of editable) nextRole[a.id] = !allOn
      return { ...prev, [role.id]: nextRole }
    })
  }

  const onGridKey = (e: KeyboardEvent<HTMLButtonElement>, rowIdx: number, colIdx: number) => {
    let nr = rowIdx
    let nc = colIdx
    if (e.key === 'ArrowRight') nc++
    else if (e.key === 'ArrowLeft') nc--
    else if (e.key === 'ArrowDown') nr++
    else if (e.key === 'ArrowUp') nr--
    else return
    const target = gridRef.current?.querySelector<HTMLButtonElement>(`button[data-cell="${nr}:${nc}"]`)
    if (target) {
      e.preventDefault()
      target.focus()
    }
  }

  const handleSave = async () => {
    if (!changes.length) return
    setSaveState('saving')
    try {
      await onSave?.(draft, changes.map(({ roleId, abilityId, granted }) => ({ roleId, abilityId, granted })))
      setSaveState('saved')
      setShowDiff(false)
    } catch {
      setSaveState('error')
    }
  }

  const handleReset = () => {
    setDraft(grants)
    setSaveState('idle')
    setShowDiff(false)
  }

  // Flat index for arrow-key row coordinates across groups.
  let rowCursor = 0

  return (
    <BosFrame status={effectiveStatus} why={why} onRetry={onRetry} label={t('acctRole.label')} height={500}>
      {() => (
        <div className={['bos bos-acct-page bos-roles', className].filter(Boolean).join(' ')}>
          <header className="bos-acct-page-head">
            <h1 className="bos-acct-h1">{t('acctRole.title')}</h1>
            {people.length ? (
              <div className="bos-roles-see">
                {seeAs ? <Face name={seeAs.name} src={seeAs.avatar} size={28} /> : null}
                <select
                  className="bos-acct-select"
                  value={seeAsId}
                  onChange={(e) => setSeeAsId(e.target.value)}
                  aria-label={t('acctRole.seeAs')}
                >
                  <option value="">{t('acctRole.everyone')}</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            ) : null}
          </header>

          {changes.length ? (
            <div className="bos-roles-diff-bar">
              <span className="bos-roles-diff-count">{t('acctRole.pendingCount', { count: formatNumber(changes.length) })}</span>
              <button type="button" className="bos-roles-diff-btn" onClick={() => setShowDiff((v) => !v)}>
                {showDiff ? t('acctRole.hideReview') : t('acctRole.review')}
              </button>
            </div>
          ) : null}

          {showDiff && changes.length ? (
            <ul className="bos-roles-diff-list" aria-label={t('acctRole.review')}>
              {changes.map((c) => (
                <li key={`${c.roleId}:${c.abilityId}`} data-kind={c.granted ? 'add' : 'rm'}>
                  <span className="bos-chip" data-tone={c.granted ? 'ok' : 'crit'}>
                    {c.granted ? t('acctRole.added') : t('acctRole.removed')}
                  </span>
                  <b>{c.roleName}</b>
                  <span className="bos-muted">{c.abilityLabel}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="bos-roles-wrap">
            <table ref={gridRef} className="bos-roles-grid" role="grid" aria-label={t('acctRole.label')}>
              <thead>
                <tr>
                  <th scope="col" className="bos-roles-sticky">{t('acctRole.ability')}</th>
                  {seeAs ? (
                    <th scope="col" className="bos-roles-col-see">{seeAs.name}</th>
                  ) : null}
                  {roles.map((r) => {
                    const dimmed = Boolean(seeAs) && !seeAs!.roleIds.includes(r.id)
                    return (
                      <th key={r.id} scope="col" data-dim={dimmed || undefined}>
                        <span className="bos-roles-head-cell">
                          <b><Trunc>{r.name}</Trunc></b>
                          {r.locked ? <Lock size={12} aria-hidden="true" /> : null}
                        </span>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => {
                  const groupHeaderRow = (
                    <tr key={`g:${group.name}`} className="bos-roles-group">
                      <th scope="row" className="bos-roles-sticky">{group.name}</th>
                      {seeAs ? <td className="bos-roles-col-see" /> : null}
                      {roles.map((r) => {
                        const onCount = group.items.filter((a) => hasGrant(draft, r.id, a.id)).length
                        const allOn = onCount === group.items.length
                        const noneOn = onCount === 0
                        const dimmed = Boolean(seeAs) && !seeAs!.roleIds.includes(r.id)
                        return (
                          <td key={r.id} data-dim={dimmed || undefined}>
                            <button
                              type="button"
                              className="bos-roles-group-btn"
                              disabled={Boolean(readOnly) || r.locked}
                              aria-label={t('acctRole.groupToggle', { group: group.name, role: r.name })}
                              onClick={() => toggleGroup(r, group.items)}
                            >
                              {allOn ? t('acctRole.allGroup') : noneOn ? t('acctRole.noneGroup') : t('acctRole.partGroup')}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  )
                  const bodyRows = group.items.map((ab) => {
                    const rIdx = rowCursor++
                    const viaRoles = seeAs ? roles.filter((r) => seeAs.roleIds.includes(r.id) && hasGrant(draft, r.id, ab.id)) : []
                    return (
                      <tr key={ab.id}>
                        <th scope="row" className="bos-roles-sticky">
                          <span className="bos-roles-ab">
                            <span>{ab.label}</span>
                            {ab.locked ? <Lock size={12} aria-hidden="true" /> : null}
                          </span>
                        </th>
                        {seeAs ? (
                          <td className="bos-roles-col-see" data-granted={viaRoles.length > 0 || undefined}>
                            {viaRoles.length ? (
                              <span className="bos-roles-via">
                                <Check size={14} aria-hidden="true" />
                                <small>{t('acctRole.grantedBy', { roles: viaRoles.map((r) => r.name).join(', ') })}</small>
                              </span>
                            ) : (
                              <span className="bos-muted">—</span>
                            )}
                          </td>
                        ) : null}
                        {roles.map((r, cIdx) => {
                          const on = hasGrant(draft, r.id, ab.id)
                          const changed = on !== hasGrant(grants, r.id, ab.id)
                          const locked = Boolean(readOnly) || Boolean(r.locked) || Boolean(ab.locked)
                          const dimmed = Boolean(seeAs) && !seeAs!.roleIds.includes(r.id)
                          return (
                            <td
                              key={r.id}
                              data-changed={changed || undefined}
                              data-dim={dimmed || undefined}
                              data-clickable={!locked || undefined}
                              className="bos-roles-cell"
                              onClick={(e) => {
                                if (locked || (e.target as HTMLElement).closest('button')) return
                                toggleCell(r, ab)
                              }}
                            >
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={on}
                                aria-label={t('acctRole.toggleCell', { ability: ab.label, role: r.name })}
                                disabled={locked}
                                data-cell={`${rIdx}:${cIdx}`}
                                data-on={on || undefined}
                                className="bos-roles-tick"
                                onClick={() => toggleCell(r, ab)}
                                onKeyDown={(e) => onGridKey(e, rIdx, cIdx)}
                              >
                                {on ? <Check size={15} aria-hidden="true" /> : <Minus size={14} aria-hidden="true" />}
                              </button>
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })
                  return [groupHeaderRow, ...bodyRows]
                })}
              </tbody>
            </table>
          </div>

          {!readOnly ? (
            <SaveBar
              dirty={changes.length > 0}
              state={saveState}
              placement="inline"
              message={t('acctRole.pendingCount', { count: formatNumber(changes.length) })}
              savedText={t('acctRole.saved')}
              saveLabel={t('acctRole.save')}
              resetLabel={t('acctRole.reset')}
              onSave={() => void handleSave()}
              onReset={handleReset}
            />
          ) : null}
        </div>
      )}
    </BosFrame>
  )
}
