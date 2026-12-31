// origin: siso build. Taking the brands' logos in and away: each change is one write to the house, and can be undone.
import { useState } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { makeKey } from '../base/make.tsx'
import type { House } from '../base/model.ts'
import { count } from '../base/words.ts'
import { takeLogo } from '../settings/take-logo.ts'
import { brandOf, small } from './logos.ts'
import { useLogosT } from './logos-words.ts'

type Makes = NonNullable<House['makes']>
type Loose = { id: string; file: string; mark: Makes[string] }
/** `names`: the brands there are. `loose`: pictures that found none of them by their name. */
export function useLogos(names: readonly string[]) {
  const box = useBox(), l = useLogosT(), { toast } = useToast(), makes = useHouse().makes ?? {}, [busy, setBusy] = useState(false), [loose, setLoose] = useState<Loose[]>([])
  const now = () => box.one('house', 'house')?.makes ?? {}, keep = (next: Makes) => box.patch('house', 'house', { makes: next })
  const put = (fresh: Makes) => {
    const many = Object.keys(fresh).length, was = now(); if (!many) return
    keep({ ...was, ...fresh }); toast({ type: 'success', title: count(many, l.added), action: { label: l.undo, onClick: () => keep(was) } })
  }
  const take = async (files: readonly File[], brand?: string) => {
    if (!files.length || busy) return
    setBusy(true); const fresh: Makes = {}, unknown: Loose[] = []
    for (const file of files) {
      const got = file.type.startsWith('image/') ? await takeLogo(file).catch(() => null) : null
      if (!got) { toast({ type: 'error', title: l.wrong.replace('{file}', file.name) }); continue }
      const mark = { url: await small(got.logo.day ?? got.logo.url), wide: got.logo.wide }, whose = brand ?? brandOf(file.name, names)
      if (whose) fresh[makeKey(whose)] = mark; else unknown.push({ id: `${file.name} ${file.size}`, file: file.name, mark })
    }
    put(fresh); setLoose((had) => [...had.filter((one) => !unknown.some((each) => each.id === one.id)), ...unknown]); setBusy(false)
  }
  const away = (brand: string) => { const was = now(), { [makeKey(brand)]: _gone, ...left } = was; keep(left); toast({ type: 'success', title: l.gone, action: { label: l.undo, onClick: () => keep(was) } }) }
  const settle = (id: string, brand?: string) => { const one = loose.find((each) => each.id === id); setLoose((had) => had.filter((each) => each.id !== id)); if (one && brand) put({ [makeKey(brand)]: one.mark }) }
  return { of: (brand: string) => makes[makeKey(brand)], busy, loose, take, away, settle }
}
