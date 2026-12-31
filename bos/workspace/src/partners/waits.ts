// origin: siso build. What of the partners waits for somebody's word: the first page lists it, and Home and a phone ask it. One list, so both say the same. Pure.
import type { Box } from '../base/box.ts'
import { formatShare } from '../base/words.ts'
import { exact } from '../till/said.ts'
import { confirmPayoutChange, setPartnerLevel } from './acts.ts'
import type { PartnerRow } from './engine.ts'
import { moveKnownStep } from './known.ts'
import { fill, type T } from './words.ts'

export interface Wait { id: string; is: 'join' | 'query' | 'payout' | 'level' | 'tax' | 'known'; partner: string; name: string; title: string; line?: string; at: number; until?: string; /** The question to be answered in words. */ query?: string; yes?: { label: string; run: (box: Box) => void } }
export function waitsOf(box: Pick<Box, 'one'>, rows: PartnerRow[], t: T, { owner, day }: { owner: boolean; day: (key: string) => string }): Wait[] {
  const currency = box.one('house', 'house')!.currency, all = rows.flatMap((row): Wait[] => {
    const { id: partner, name, partner: is, ledger, progress } = row, here = { partner, name }, pending = is.payout?.pending
    return [
      ...(owner && row.state === 'asked' ? [{ ...here, id: `join-${partner}`, is: 'join' as const, title: fill(t.wJoin, { name }), ...(is.asked?.why ? { line: is.asked.why } : {}), at: is.asked?.at ?? row.buyer.at }] : []),
      ...row.openQueries.map((one): Wait => ({ ...here, id: `query-${one.id}`, is: 'query', title: fill(t.wQuery, { name }), line: `${one.why} ${fill(t.answerBy, { day: day(one.due) })}`, at: one.at, until: one.due, query: one.id })),
      ...(owner && pending ? [{ ...here, id: `payout-${partner}-${pending.at}`, is: 'payout' as const, title: fill(t.wPayout, { name }), line: fill(t.wPayoutLine, { bank: pending.bank ?? pending.how, tail: pending.account?.replace(/\W/g, '').slice(-4) ?? '' }), at: pending.at, yes: { label: t.checked, run: (at: Box) => { confirmPayoutChange(at, partner) } } }] : []),
      ...(owner && row.state === 'active' && progress.reached && progress.next ? [{ ...here, id: `level-${partner}-${progress.next.id}`, is: 'level' as const, title: fill(t.wLevel, { name, level: progress.next.name }), line: fill(t.wLevelLine, { a: formatShare(is.bps / 100), b: formatShare(progress.next.bps / 100) }), at: row.lastAt ?? row.buyer.at, yes: { label: t.moveUp, run: (at: Box) => { setPartnerLevel(at, partner, progress.next!.id) } } }] : []),
      ...(row.state !== 'asked' && ledger.needTax && !ledger.hasTax && ledger.due > 0 && !ledger.belowMin ? [{ ...here, id: `tax-${partner}`, is: 'tax' as const, title: fill(t.wTax, { name }), line: fill(t.wTaxLine, { sum: exact(ledger.due, currency) }), at: row.lastAt ?? row.buyer.at }] : []),
      ...row.known.filter((one) => one.step === 'received').map((one): Wait => ({ ...here, id: `known-${one.id}`, is: 'known', title: fill(t.wKnown, { name, who: one.name }), line: [one.need, one.textOnly ? fill(t.wKnownText, { who: one.name.split(' ')[0]! }) : one.contact].filter(Boolean).join('. '), at: one.at, yes: { label: t.begin, run: (at) => { moveKnownStep(at, one.id, 'talking') } } })),
    ]
  })
  const rank = { query: 0, payout: 1, join: 2, level: 3, tax: 4, known: 5 }
  return all.sort((a, z) => rank[a.is] - rank[z.is] || a.at - z.at)
}
