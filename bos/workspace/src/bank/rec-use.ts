// origin: a partner's screen, taken over as code and set on the box. What matching the money reads, live.
import { useMemo } from 'react'
import { isFormulaLike, useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { bookOf, centsIn } from '../cash/book.ts'
import { dayKey } from '../fields/values.ts'
import { isDone, linesOf, standsOf } from './books.ts'
import { papers, type Paper } from './check.ts'
import { useWaiting } from './use-bank.ts'

export function usePapers() {
  const box = useBox(), waits = useWaiting(), today = dayKey(useNow(60_000)), drawers = useAll('drawer'), odds = useAll('odd'), ways = useAll('transit'), calls = useAll('call'), reports = useAll('report')
  return { today, waits, all: useMemo(() => papers(box, waits, today), [box, waits, today, drawers, odds, ways, calls, reports]) }
}
/** The whole bank in the money of the house: what the statements end on, and what the cash book has there. The difference is lines nobody has matched,
 *  and money of ours no line shows yet. */
export function useBalances() {
  const box = useBox(), { currency } = useHouse(), made = [useAll('entry'), useAll('account'), useAll('statement'), useAll('payment'), useAll('bill'), useAll('order'), useAll('buy'), useAll('drawer'), useAll('house')]
  return useMemo(() => {
    const accounts = box.all('account').filter((one) => one.currency === currency), book = bookOf(box), last = (id: string) => { const lines = linesOf(box, id), stand = standsOf(box, box.one('account', id)!).at(-1); return (stand?.cents ?? 0) + lines.filter((one) => !stand || one.on > stand.on).reduce((n, one) => n + one.cents, 0) }
    const bank = accounts.reduce((n, one) => n + last(one.id), 0), lines = accounts.flatMap((one) => linesOf(box, one.id)), beside = new Set<string>(); let open = 0
    for (const line of lines) if (line.did && isDone(box, line)) for (const act of line.did.acts) beside.add(`${act.do}/${act.id}`); else open += line.cents
    const way = book.rows.reduce((n, one) => (one.left && !beside.has(one.key) ? n + centsIn(one, 'bank') : n), 0)
    return { bank, book: book.now?.bank, open, way }
  }, [box, currency, ...made])
}
/** A sheet anybody can open: a mark on top so that it reads the letters right, and no cell that a sheet would take for a sum to work out. */
export function sheetOf(head: string[], rows: string[][]): string { const cell = (text: string) => `"${(isFormulaLike(text) ? `'${text}` : text).replaceAll('"', '""')}"`; return `\ufeff${[head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}` }
export function save(name: string, text: string) { const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); link.download = `${name}.csv`; link.click(); URL.revokeObjectURL(link.href) }
export type { Paper }
