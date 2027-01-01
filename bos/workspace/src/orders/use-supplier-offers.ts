// Offer lookups belong to one query. A late response must not replace the next set of choices.
import { useEffect, useEffectEvent, useState } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import { serverSays } from './said.ts'
import { useSupplierWords, type OfferChoice } from './supplier-words.ts'

export function useSupplierOffers(stock: string | undefined, propose: boolean | undefined, refresh: number, onSoleOffer: (offer: OfferChoice) => void) {
  const box = useBox(), w = useSupplierWords(), { lang } = useHouse(), choose = useEffectEvent(onSoleOffer)
  const [query, search] = useState(''), [offers, show] = useState<OfferChoice[]>(), [error, say] = useState(''), [deniedWho, setDeniedWho] = useState<string[] | undefined>()
  useEffect(() => {
    let active = true
    async function load() {
      const response = await box.source.orderFromSupplier?.({ action: 'options', ...(stock ? { rows: [stock] } : { query, propose: !!propose }) })
      const result = await response?.json()
      if (!active) return
      if (!response?.ok) {
        if (response?.status === 403) setDeniedWho(Array.isArray(result?.who) ? result.who.filter((s: unknown): s is string => typeof s === 'string' && !!s.trim()) : [])
        return say(serverSays(result?.why, lang) ?? w.failed)
      }
      setDeniedWho(undefined)
      const options: OfferChoice[] = result.offers
      show(options)
      // A changed price or quantity needs an explicit new selection.
      if (stock && !refresh && options.length === 1) choose(options[0]!)
    }
    show(undefined)
    say('')
    setDeniedWho(undefined)
    const timer = setTimeout(() => void load().catch(() => { if (active) say(w.failed) }), query ? 180 : 0)
    return () => { active = false; clearTimeout(timer) }
  }, [box, stock, propose, refresh, query, w, lang])
  return { offers, error, deniedWho, search }
}
