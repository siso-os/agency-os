// origin: siso build. The bank as a page holds it: which lines wait, worked out again only when something of it changed.
import { useMemo, useState } from 'react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Account, Entry } from '../base/model.ts'
import { count } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import type { Kind } from '../base/model.ts'
import { waiting, worldOf } from './books.ts'
import { LINES } from './said.ts'

/** Everything a guess is made of. */
const MADE_OF: Kind[] = ['entry', 'account', 'bill', 'payment', 'order', 'habit', 'transit']
function useMade() { const box = useBox(), all = MADE_OF.map((of) => useAll(of)); return { box, all } }
export function useWaiting() { const { box, all } = useMade(); return useMemo(() => waiting(box), [box, ...all]) }
export function useWorld() { const { box, all } = useMade(); return useMemo(() => worldOf(box), [box, ...all]) }
export const useLines = () => { const { lang } = useHouse(); return (n: number) => count(n, LINES[lang === 'vi' ? 'vi' : 'en']) }
/** "−12.99" in the money of its account, with "+" for what came. */
export function useSum() {
  const box = useBox(), house = useHouse(); useAll('account')
  const money = (of?: string) => box.one('account', of)?.currency ?? house.currency, plain = (cents: number, account?: string) => minor(Math.abs(cents), money(account), money(account) === house.currency)
  return { money, plain, signed: (cents: number, account?: string) => `${cents < 0 ? '−' : ''}${plain(cents, account)}`, of: (one: Pick<Entry, 'cents' | 'account'>) => `${one.cents < 0 ? '−' : '+'}${plain(one.cents, one.account)}` }
}
/** The account a page is about: the one that was picked, else the first. */
export function useAccount(said?: string): { all: Account[]; one: Account | undefined; pick: (id: string) => void } { const all = [...useAll('account')].sort((a, z) => a.at - z.at), [id, pick] = useState(said); return { all, one: all.find((each) => each.id === id) ?? all[0], pick } }
