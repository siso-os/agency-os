// origin: siso build. Reactive state and actions for the supplier star-flag (⭐) review & learning queue.
import { useCallback, useMemo, useState } from 'react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { foldVi } from '../base/fold.ts'
import type { StarDecision, StarReason, StarRule } from './kinds.ts'
import {
  STAR_REASONS,
  resolveStarItem,
  revokeStarRuleInBox,
  starQueueOf,
  type StarFlag,
  type StarMutationResult,
  type StarQueueItem,
  type WorkspaceStarQueue,
} from './star-queue.ts'

export type StarTabView = 'queue' | 'rules'

/** Lightweight live count of unresolved ⭐ lines for the Supply tab badge. Omitted when the viewer only receives a redacted subset. */
export function useStarCount(): number | undefined {
  const box = useBox(), lists = useAll('supply'), people = useAll('person'), roles = useAll('role')
  return useMemo(() => {
    const queue = starQueueOf(box)
    return queue.seesWholeCount ? queue.starred.length : undefined
  }, [box, lists, people, roles])
}

export interface StarQueueController {
  queue: WorkspaceStarQueue
  lang: 'en' | 'vi'
  view: StarTabView
  setView: (next: StarTabView) => void
  seller: string
  setSeller: (next: string) => void
  reason: StarReason | ''
  setReason: (next: StarReason | '') => void
  query: string
  setQuery: (next: string) => void
  remember: boolean
  setRemember: (next: boolean) => void
  visibleReasons: readonly StarReason[]
  visibleItems: StarQueueItem[]
  visibleRules: StarRule[]
  whoName: (personId: string) => string
  supplierName: (sellerId: string) => string
  resolve: (item: StarQueueItem, flag: StarFlag, decision: StarDecision) => StarMutationResult
  revoke: (rule: StarRule) => StarMutationResult
  clearFilters: () => void
}

export function useStarQueue(initialSeller = ''): StarQueueController {
  const box = useBox()
  const house = useHouse()
  const lists = useAll('supply')
  const rows = useAll('row')
  const people = useAll('person')
  const roles = useAll('role')

  const [view, setView] = useState<StarTabView>('queue')
  const [seller, setSeller] = useState(initialSeller)
  const [reason, setReason] = useState<StarReason | ''>('')
  const [query, setQuery] = useState('')
  const [remember, setRemember] = useState(true)

  const lang: 'en' | 'vi' = house.lang === 'vi' ? 'vi' : 'en'
  const queue = useMemo(() => starQueueOf(box), [box, lists, rows, people, roles])

  const visibleReasons = useMemo(
    () => (queue.showCosts ? STAR_REASONS : STAR_REASONS.filter((one) => one !== 'price_outlier')),
    [queue.showCosts],
  )

  const foldedQuery = foldVi(query)

  const visibleItems = useMemo(() => {
    return queue.starred.filter((item) => {
      if (seller && item.supplier !== seller) return false
      if (reason && !item.flags.some((flag) => flag.reason === reason)) return false
      if (!foldedQuery) return true
      const hay = foldVi([
        item.code,
        item.name,
        item.supplierName ?? '',
        item.colour ?? '',
        item.unit ?? '',
        ...item.flags.map((flag) => flag.raw),
      ].join(' '))
      return hay.includes(foldedQuery)
    })
  }, [queue.starred, seller, reason, foldedQuery])

  const visibleRules = useMemo(() => {
    return queue.rules.filter((rule) => {
      if (seller && rule.supplier !== seller) return false
      if (reason && rule.pattern.reason !== reason) return false
      if (!foldedQuery) return true
      const hay = foldVi([
        rule.pattern.raw ?? '',
        rule.pattern.folded,
        rule.pattern.code ?? '',
        rule.decision.colour ?? '',
        rule.decision.unit ?? '',
        rule.decision.code ?? '',
        rule.decision.name ?? '',
      ].join(' '))
      return hay.includes(foldedQuery)
    })
  }, [queue.rules, seller, reason, foldedQuery])

  const whoName = useCallback(
    (personId: string) => box.one('person', personId)?.name || personId,
    [box, people],
  )

  const supplierName = useCallback(
    (sellerId: string) => {
      const found = queue.suppliers.find((one) => one.id === sellerId)
      if (found) return found.name
      const row = box.one('row', sellerId)
      return (row && typeof row.values.name === 'string' && row.values.name.trim()) || sellerId
    },
    [box, queue.suppliers, rows],
  )

  const resolve = useCallback(
    (item: StarQueueItem, flag: StarFlag, decision: StarDecision): StarMutationResult => {
      if (!item.supplyId) return { ok: false, error: 'missing' }
      return resolveStarItem(box, {
        supplyId: item.supplyId,
        item,
        flag,
        decision,
        remember,
      })
    },
    [box, remember],
  )

  const revoke = useCallback(
    (rule: StarRule): StarMutationResult => revokeStarRuleInBox(box, { ruleId: rule.id }),
    [box],
  )

  const clearFilters = useCallback(() => {
    setSeller('')
    setReason('')
    setQuery('')
  }, [])

  return {
    queue,
    lang,
    view,
    setView,
    seller,
    setSeller,
    reason,
    setReason,
    query,
    setQuery,
    remember,
    setRemember,
    visibleReasons,
    visibleItems,
    visibleRules,
    whoName,
    supplierName,
    resolve,
    revoke,
    clearFilters,
  }
}
