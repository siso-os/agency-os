// origin: siso build. The suppliers one can choose by hand for a sale, as the server lists them for whoever asks.
import { useEffect, useState } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import { serverSays } from './said.ts'
import { useSupplierWords } from './supplier-words.ts'

export function useSellers(setError: (why: string) => void): { id: string; name: string }[] | undefined {
  const box = useBox(), w = useSupplierWords(), { lang } = useHouse()
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>()
  useEffect(() => {
    let active = true
    box.source.orderFromSupplier?.({ action: 'suppliers' })
      .then(async res => {
        const body = await res.json().catch(() => null)
        if (!active) return
        if (!res.ok) return setError(serverSays(body?.why, lang) ?? w.failed)
        setSuppliers(Array.isArray(body?.suppliers) ? body.suppliers : [])
      })
      .catch(() => { if (active) setError(w.failed) })
    return () => { active = false }
  }, [box, lang, setError, w.failed])
  return suppliers
}
