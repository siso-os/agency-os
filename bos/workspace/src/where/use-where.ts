// origin: siso build. The table of the country, once it is needed, and the mounted CountryPack's address tidier.
import { useContext, useEffect, useMemo, useState } from 'react'
import { BoxContext } from '../base/box.ts'
import { hasTable, tableOf, type Reading } from './read.ts'

/** How an address is called today, where that is not what stands there. */
export function useToday(place: string, currency: string): Reading | undefined {
  const box = useContext(BoxContext)
  const pack = box?.pack
  const enabled = pack?.addresses && pack.currency === currency
  const localAddresses = box?.localPack?.addresses
  const tidy = enabled ? box?.source.pack?.tidyAddress ?? localAddresses?.clean : undefined
  const trimmed = place.trim()
  const [read, setRead] = useState<Awaited<ReturnType<typeof tableOf>>>(), asks = enabled && hasTable(currency) && trimmed.length > 5
  const [packHit, setPackHit] = useState<Reading | undefined>()
  useEffect(() => { let here = true; if (asks) void tableOf(currency).then((one) => { if (here) setRead(() => one) }, () => undefined); return () => { here = false } }, [asks, currency])
  const local = useMemo(() => (asks ? read?.(place) : undefined), [asks, read, place])

  useEffect(() => {
    if (!tidy || trimmed.length <= 5 || local) { setPackHit(undefined); return }
    const parts = trimmed.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean)
    const province = parts.at(-1)
    if (!province) { setPackHit(undefined); return }
    const line = parts.length > 1 ? parts.slice(0, -1).join(', ') : undefined
    let alive = true
    const timer = setTimeout(() => {
      void Promise.resolve().then(() => tidy({ ...(line ? { line } : {}), province })).then((cleaned) => {
        if (!alive) return
        if (!cleaned.province || (!cleaned.reasons.includes('province_merged') && !cleaned.ward)) { setPackHit(undefined); return }
        const now = [cleaned.line ?? line, cleaned.ward?.name, cleaned.province.name].filter(Boolean).join(', ')
        setPackHit(now && now !== trimmed ? { now, sure: !cleaned.needsReview } : undefined)
      }, () => { if (alive) setPackHit(undefined) })
    }, 120)
    return () => { alive = false; clearTimeout(timer) }
  }, [tidy, trimmed, local])

  return enabled ? local ?? packHit : undefined
}
