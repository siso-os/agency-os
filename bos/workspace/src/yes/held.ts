// origin: siso build. What waits for a yes, said on one line: "Budget: $14,000 → $19,500".
import type { Box } from '../base/box.ts'
import type { Bill, Change, Deed, Kind, Order, Payment, Person, Row } from '../base/model.ts'
import { fieldsChanged } from '../hands/lines.ts'
import { howOf, undoesThree } from '../hands/told.ts'
import { billSum, minor } from '../money/sums.ts'
import { bringsBack, sumOf } from '../order-rules/order.ts'
import { say } from '../fields/values.ts'
import { creditSays } from '../debts/limit-say.ts'
import { CREDIT, isJoin } from './gate.ts'

const RIGHTS = { en: { owner: 'Owner', member: 'Member', guest: 'Guest' }, vi: { owner: 'Chủ', member: 'Thành viên', guest: 'Khách' } }
export const rightsSay = (box: Box, access: Person['access']) => RIGHTS[box.one('house', 'house')?.lang === 'vi' ? 'vi' : 'en'][access]
/** Before and after of one edit. Nothing where its name says it all. */
function turn(box: Box, one: Change): string {
  if (one.of === 'bill') { const bill = (one.now ?? one.was) as Bill; return minor(billSum(bill).all, bill.currency, bill.currency === box.one('house', 'house')?.currency) }
  if (one.of === 'order' || one.of === 'payment') { const is = one.now ?? one.was, { currency } = is as Order | Payment; return minor(one.of === 'order' ? bringsBack(one.was as Order | null, one.now as Order | null)?.all ?? sumOf(is as Order).all : (is as Payment).amount, currency, currency === box.one('house', 'house')?.currency) }
  if (one.of === 'person' && one.now) { const was = one.was as Person | null, now = rightsSay(box, (one.now as Person).access); return was ? `${rightsSay(box, was.access)} → ${now}` : now }
  if (one.of !== 'row' || howOf(one) !== 'changed') return ''
  return fieldsChanged(box, one).filter(({ field }) => !['long', 'picture', 'file'].includes(field.type)).slice(0, 2).map(({ table, field }) => { const was = say(box, table, one.was as Row, field), now = say(box, table, one.now as Row, field); return `${field.name}: ${was ? `${was} → ` : ''}${now || '–'}` }).join(', ')
}
/** Why a set-off is undone, in the words of whoever asks. Its payments and its invoice are no sums to add up: they are the same money. */
export const undoneWhy = (changes: Change[]): string => undoesThree(changes) ? changes.flatMap(({ of, now }) => of === 'triOffset' ? (now as { steps?: { why?: string }[] } | null)?.steps?.at(-1)?.why ?? [] : []).join('. ') : ''
export const turnSays = (box: Box, deed: Pick<Deed, 'changes'> & Partial<Pick<Deed, 'gates'>>) => isJoin(deed.changes) ? '' : undoesThree(deed.changes) ? undoneWhy(deed.changes) : (deed.gates?.includes(CREDIT) && creditSays(box, deed.changes, box.one('house', 'house')?.lang === 'vi' ? 'vi' : 'en')) || deed.changes.slice(0, 2).map((one) => turn(box, one)).filter(Boolean).join(', ')
/** What stands still about one thing until somebody says yes. */
export const heldOn = (deeds: Deed[], of: Kind, id: string) => deeds.filter((one) => one.state === 'asks' && !!one.gates && one.changes.some((each) => each.of === of && each.item === id))
