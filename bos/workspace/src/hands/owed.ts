// origin: siso build. Who owes, for the assistant: how much, how late, and what they promised, as the page "Who owes" has it.
import type { Box } from '../base/box.ts'
import { debtors, type Debtor } from '../debts/owed.ts'
import { major } from '../base/money-say.ts'
import { dayKey } from '../fields/values.ts'

const SAYS = { waits: 'promised', today: 'promised for today', grace: 'promised, the money may still come', missed: 'broke the promise of' }, MOST = 30
const sum = (cents: number, currency: string) => `${major(cents, currency)} ${currency}`
function saysOf(one: Debtor): string {
  const past = [...one.kept.values()], kept = past.filter((is) => is === 'kept').length, broke = past.filter((is) => is === 'missed').length
  return [`owes ${sum(one.owes, one.currency)}`, one.over ? `${sum(one.over, one.currency)} of it late, the oldest ${one.late} days` : 'nothing late', one.word ? `${SAYS[one.word.is]} ${sum(one.word.cents, one.currency)} by ${one.word.on}` : '', kept || broke ? `promises kept ${kept}, broken ${broke}` : ''].filter(Boolean).join(', ')
}
/** Broken promises first, then as the page has them. */
export function debtsNow(box: Box, now = Date.now()): string {
  const all = debtors(box, dayKey(now)), list = [...all.filter((one) => one.word?.is === 'missed'), ...all.filter((one) => one.word?.is !== 'missed')]
  return list.length ? `${list.slice(0, MOST).map((one) => `${one.name}: ${saysOf(one)}${one.row ? ` (row/${one.row.id})` : ''}`).join('\n')}${list.length > MOST ? `\nand ${list.length - MOST} more` : ''}\nWhether a promise was kept is read from the payments. People write down a new one at #/debts or in the call.` : 'Nobody owes anything.'
}
export const owesOf = (box: Box, row: string, now = Date.now()): string => { const some = debtors(box, dayKey(now)).filter((one) => one.row?.id === row); return some.length ? `Of our money: ${some.map(saysOf).join('; ')}` : '' }
