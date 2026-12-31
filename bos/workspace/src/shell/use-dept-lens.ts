// origin: siso build. Tiny zero-import lens hook for the shell: keeps department switcher state without pulling the departments bundle into the first page.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import type { NotchPlace } from '@siso-blocks/bos'
import { useAll, useHouse, useMe } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Department } from '../base/model.ts'
import { go } from '../base/words.ts'
import { isOwner } from '../base/line.ts'

const SHARED = new Set(['home', 'talk', 'files', 'docs', 'calendar'])
const prefKey = (houseName: string, personId: string) => `ws-dept:${fold(houseName || 'house')}:${personId}`
const same = (a: string, b: string) => fold(a.trim()) === fold(b.trim())

function subscribePref(onChange: () => void): () => void {
  const onEvent = () => onChange()
  window.addEventListener('ws-dept-pref', onEvent)
  window.addEventListener('storage', onEvent)
  return () => {
    window.removeEventListener('ws-dept-pref', onEvent)
    window.removeEventListener('storage', onEvent)
  }
}

function readPref(key: string): string {
  try { return localStorage.getItem(key) ?? '' } catch { return '' }
}

function writePref(key: string, value: string): void {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch { /* storage unavailable */ }
  try { window.dispatchEvent(new CustomEvent('ws-dept-pref')) } catch { /* non-browser */ }
}

export function useDeptLens(companyOn: boolean, at: string, firstPath?: string) {
  const house = useHouse()
  const me = useMe()
  const allDepts = useAll('department')
  const owner = isOwner(me)
  const key = prefKey(house.name, me.id)
  const stored = useSyncExternalStore(subscribePref, () => readPref(key), () => '')

  const ordered = useMemo(
    () => [...allDepts].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
    [allDepts],
  )
  const mine = useMemo(() => {
    if (!ordered.length) return [] as Department[]
    if (owner) return ordered
    return ordered.filter((d) =>
      me.dept === d.id
      || d.head === me.id
      || d.people.includes(me.id)
      || (!!me.team.trim() && d.teams.some((team) => same(team, me.team))),
    )
  }, [ordered, owner, me.dept, me.id, me.team])

  const enabled = companyOn && ordered.length > 0
  const locked = !owner && mine.length === 1 ? mine[0] : undefined
  const urlDept = at === 'dept' && firstPath && mine.some((d) => d.id === firstPath) ? firstPath : ''
  const activeId = !enabled ? '' : locked ? locked.id : urlDept || (stored && mine.some((d) => d.id === stored) ? stored : '')
  const activeDept = useMemo(() => mine.find((d) => d.id === activeId), [mine, activeId])

  useEffect(() => {
    if (!enabled || !locked || at !== 'home') return
    // Once this page is drawn, and not in the middle of it: a page turns at once, and one page cannot be drawn inside another.
    let still = true
    queueMicrotask(() => { if (still) go('dept', locked.id) })
    return () => { still = false }
  }, [enabled, locked, at])

  const pick = useCallback((deptId: string) => {
    writePref(key, deptId)
  }, [key])

  const applyPlaces = useCallback((places: NotchPlace[], fallback: (items: NotchPlace[]) => NotchPlace[]): NotchPlace[] => {
    // Hide the Company entry when departments are off/empty or the viewer is not an owner.
    const gated = places.map((one) => (one.id === 'company' && (!enabled || !owner) ? { ...one, aside: true } : one))
    if (!enabled || !activeDept) return fallback(gated)

    const vi = house.lang === 'vi'
    const aside = gated.filter((one) => one.aside)
    const there = gated.filter((one) => !one.aside)
    const byId = new Map(there.map((one) => [one.id, one]))
    const picked = new Set<string>()
    const front: NotchPlace[] = []

    // Department's own menu items first, with optional lens rename.
    for (const item of activeDept.menu) {
      const place = byId.get(item.id)
      if (!place || picked.has(place.id)) continue
      picked.add(place.id)
      front.push({ ...place, label: item.label?.trim() || place.label, part: activeDept.name })
    }
    // Shared essentials always stay in reach.
    for (const id of SHARED) {
      const place = byId.get(id)
      if (!place || picked.has(place.id)) continue
      picked.add(place.id)
      front.push({ ...place, part: vi ? 'Dùng chung' : 'Shared' })
    }
    // Everything else stays reachable behind More (never hidden as a security wall).
    const rest = there
      .filter((one) => !picked.has(one.id))
      .map((one) => ({ ...one, part: vi ? 'Khác' : 'More' }))

    return [...front, ...rest, ...aside]
  }, [enabled, owner, activeDept, house.lang])

  return {
    enabled,
    depts: mine,
    activeId,
    activeDept,
    locked: !!locked,
    canSeeCompany: enabled && owner,
    pick,
    applyPlaces,
  }
}
