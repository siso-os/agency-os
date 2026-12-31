// origin: a partner's rule, taken over as code and set on the box. How much somebody may owe us, where a business writes that down: a field of
// their page. Nothing written is no limit; nought is "pays at once". By itself, because every edit is asked whether it needs this.
import { fold } from './fold.ts'
import type { Bill, Change, Order, Row, Table } from './model.ts'

const LIMIT = /\b(credit limit|limit|han muc)\b/
export const limitField = (table: Table | undefined) => table?.fields.find((one) => ['number', 'money'].includes(one.type) && LIMIT.test(fold(one.name)))
const TERM = /\b(days to pay|payment days|payment term|so ngay tra tien|so ngay no|han no)\b/
/** How many days they have to pay, where a business writes that down. */
export const daysField = (table: Table | undefined) => table?.fields.find((one) => one.type === 'number' && TERM.test(fold(one.name)))
/** As it is written, in whole money. */
export const limitIn = (table: Table | undefined, row: Row | undefined): number | undefined => { const field = limitField(table), value = field && row?.values[field.id]; return typeof value === 'number' && value >= 0 ? value : undefined }
type Step = Pick<Change, 'of' | 'was' | 'now'>
/** The people an edit could make owe more, or let owe more. Most edits are about neither. */
export const owers = (step: Step[]): string[] => [...new Set(step.flatMap(({ of, was, now }) => (of === 'order' || of === 'bill' ? ((now as Order | Bill | null)?.row ?? []) : of === 'row' && was && now ? (now as Row).id : [])))]
