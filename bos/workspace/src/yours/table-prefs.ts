// origin: siso build. Per-person server-saved filters and chosen columns, layered with optional role defaults.
// Built on Person.personal (`yours/choices.ts`): private to each person, validated by the server, and removed cleanly when empty.
import { useCallback, useMemo } from 'react'
import { colsKey, filterKey, type SavedFilterSort, type SavedFilterValue } from './choices.ts'
import { usePersonal } from './use-personal.ts'

const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/** Clean a filter map against an optional key allowlist, dropping empty or unsafe values. */
export function sanitizeFilters(
  raw: Record<string, string | string[] | undefined> | undefined,
  allowed?: readonly string[],
): Record<string, string | string[]> {
  if (!raw || typeof raw !== 'object') return {}
  const allow = allowed ? new Set(allowed) : null
  const out: Record<string, string | string[]> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (BAD_KEYS.has(k) || !/^[a-zA-Z0-9._-]{1,48}$/.test(k)) continue
    if (allow && !allow.has(k)) continue
    if (typeof v === 'string') {
      const trimmed = v.slice(0, 200)
      if (trimmed) out[k] = trimmed
    } else if (Array.isArray(v)) {
      const items = v.filter((item): item is string => typeof item === 'string' && item.length > 0).map((item) => item.slice(0, 200)).slice(0, 50)
      if (items.length) out[k] = items
    }
  }
  return out
}

export const isEmptySavedFilter = (value: SavedFilterValue): boolean => Object.keys(value.filters).length === 0 && !value.sort

/** Read and write per-person saved filters & sort for `screen`, synced on the server via `Person.personal`. */
export function useSavedFilters(screen: string, opts?: { allowed?: readonly string[] }) {
  const personal = usePersonal()
  const key = filterKey(screen)
  const stored = personal.active[key]?.value as SavedFilterValue | undefined
  const allowed = opts?.allowed
  const filters = useMemo(() => sanitizeFilters(stored?.filters, allowed), [stored, allowed])
  const sort = stored?.sort ?? null
  const hasSaved = !!stored && !isEmptySavedFilter({ filters, sort })

  const update = useCallback((nextFilters: Record<string, string | string[] | undefined>, nextSort?: SavedFilterSort | null) => {
    const clean = sanitizeFilters(nextFilters, allowed)
    const resolvedSort = nextSort === undefined ? sort : nextSort
    const value: SavedFilterValue = resolvedSort ? { filters: clean, sort: resolvedSort } : { filters: clean }
    if (isEmptySavedFilter(value)) {
      if (stored !== undefined) personal.reset(key)
      return
    }
    if (stored && JSON.stringify(stored) === JSON.stringify(value)) return
    personal.change(key, value)
  }, [allowed, key, personal, sort, stored])

  const setFilters = useCallback((next: Record<string, string | string[] | undefined>) => {
    update(next, sort)
  }, [sort, update])

  const setSort = useCallback((next: SavedFilterSort | null) => {
    update(filters, next)
  }, [filters, update])

  const clear = useCallback(() => {
    personal.reset(key)
  }, [key, personal])

  return { filters, sort, setFilters, setSort, update, clear, hasSaved }
}

/** Read and write per-person chosen table columns for `screen`, synced on the server via `Person.personal`.
 *  Always keeps `required` columns visible and strips any column not in `allowed` (e.g., role-hidden columns). */
export function useSavedColumns(screen: string, opts?: { required?: readonly string[]; allowed?: readonly string[] }) {
  const personal = usePersonal()
  const key = colsKey(screen)
  const stored = personal.active[key]?.value as string[] | undefined
  const required = opts?.required
  const allowed = opts?.allowed

  const columns = useMemo(() => {
    if (!stored?.length) return undefined
    const allow = allowed ? new Set(allowed) : null
    const list = stored.filter((id) => !allow || allow.has(id))
    for (const req of required ?? []) {
      if ((!allow || allow.has(req)) && !list.includes(req)) list.unshift(req)
    }
    return list.length ? list : undefined
  }, [stored, allowed, required])

  const setColumns = useCallback((next: string[] | undefined) => {
    if (!next?.length) { personal.reset(key); return }
    const allow = allowed ? new Set(allowed) : null
    const clean: string[] = []
    for (const req of required ?? []) {
      if ((!allow || allow.has(req)) && !clean.includes(req)) clean.push(req)
    }
    for (const id of next) {
      if ((!allow || allow.has(id)) && !clean.includes(id)) clean.push(id)
    }
    if (!clean.length) personal.reset(key)
    else personal.change(key, clean.slice(0, 80))
  }, [allowed, key, personal, required])

  const toggle = useCallback((id: string, on: boolean, current: readonly string[]) => {
    if (!on && required?.includes(id)) return
    const next = on ? [...current, id] : current.filter((each) => each !== id)
    setColumns(next)
  }, [required, setColumns])

  const reset = useCallback(() => {
    personal.reset(key)
  }, [key, personal])

  return { columns, setColumns, toggle, reset, isCustom: !!columns }
}
