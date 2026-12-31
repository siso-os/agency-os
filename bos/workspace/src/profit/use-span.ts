// origin: siso build. The day, week or month somebody looks at among the sellers. It stays while they go from the list to one of them.
import { useMemo, useSyncExternalStore } from 'react'
import { getLocale, intlLocale, dateFormat } from '@siso-blocks/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import { promised } from '../base/words.ts'
import { onlyOwn, spanAt, spanBefore, sellersFor, type SpanIs } from './sellers.ts'
import { useToday } from './use.ts'

const ears = new Set<() => void>(); let kept: { is: SpanIs; back: number } = { is: 'week', back: 0 }
const hear = (run: () => void) => { ears.add(run); return () => { ears.delete(run) } }, keep = (next: typeof kept) => { kept = next; for (const one of ears) one() }
export function useSpan() {
  const { is, back } = useSyncExternalStore(hear, () => kept, () => kept), today = useToday()
  return useMemo(() => ({ is, back, today, one: spanAt(is, today, back), before: spanBefore(is, today, back), running: back === 0, set: (next: SpanIs) => keep({ is: next, back: 0 }), go: (many: number) => keep({ is, back: Math.max(0, back - many) }) }), [is, back, today])
}
export function useSellersFor() { const box = useBox(), me = useMe(), people = useAll('person'), roles = useAll('role'), house = useAll('house'); return useMemo(() => sellersFor(box, me), [box, me, people, roles, house]) }
/** Whoever is here, when the report is their own sales and nothing else (`onlyOwn`). */
export function useOnlyOwn() { const box = useBox(), me = useMe(), people = useAll('person'), roles = useAll('role'), house = useAll('house'); return useMemo(() => (onlyOwn(box, me) ? me : undefined), [box, me, people, roles, house]) }
const at = (day: string) => new Date(`${day}T12:00:00`)
/** The span in words: the day, the first and last day of a week, or the month. */
export function spanSays({ is, one }: { is: SpanIs; one: { from: string; until: string } }): string {
  const lang = intlLocale(getLocale()), big = (word: string) => word.charAt(0).toLocaleUpperCase(lang) + word.slice(1), year = one.from.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' as const }
  return is === 'day' ? big(promised(one.from)) : is === 'week' ? dateFormat(lang, { day: 'numeric', month: 'short', ...year }).formatRange(at(one.from), at(one.until)) : big(dateFormat(lang, { month: 'long', ...year }).format(at(one.from)))
}
