// origin: siso build. What went wrong for several people is one thing with one cause: "Uploads do not work for 3 people since 09:00". Pure.
import type { Snag } from '../base/model.ts'

export type CauseKind = 'upload' | 'sent' | 'outside' | 'server' | 'page'
/** `all`: every one of them, the newest first. `people`: how many it met; 0 when nobody can say. */
export interface Cause { key: string; kind: CauseKind; of?: string; people: number; times: number; since: number; last: number; all: Snag[] }
const lastOf = (one: Snag) => one.last ?? one.at
/** The kind of an error, without the place in the program: that is another one in every version. */
const nameOf = (error = '') => error.split(' · ')[0]!.trim()
export function kindOf(one: Pick<Snag, 'how' | 'page' | 'error' | 'sent'>): CauseKind { return /^Upload\b/.test(one.error ?? '') ? 'upload' : one.how === 'outside' ? (one.sent || /^Form\b/.test(one.error ?? '') ? 'sent' : 'outside') : one.page.startsWith('#') ? 'page' : 'server' }
export function causeOf(one: Snag): string {
  const kind = kindOf(one), side = one.how === 'outside' ? 'out' : 'in', where = one.page.replace(/^#?\//, '').split('/')[0] ?? ''
  // An upload that is refused as too large is refused everywhere: which page it was on says nothing.
  return kind === 'upload' ? `${side} upload ${nameOf(one.error)}` : `${side} ${kind} ${where} ${one.error ?? ''}`
}
/** Whether it stops people: one who met it once may have had a blip. Two of them, or the same one twice, is no accident. */
export const isStopping = ({ people, times }: Pick<Cause, 'people' | 'times'>) => people > 1 || times > 1
/** Only what was noticed is put together; what somebody took the trouble to write stands alone. The one that met most people first. */
export function causes(snags: Snag[]): Cause[] {
  const heaps = new Map<string, Snag[]>()
  for (const one of snags) if (one.how !== 'said') heaps.set(causeOf(one), [...(heaps.get(causeOf(one)) ?? []), one])
  return [...heaps].map(([key, some]): Cause => {
    const all = some.sort((a, z) => lastOf(z) - lastOf(a)), known = new Set(all.map((one) => one.by).filter(Boolean)).size, strangers = all.reduce((n, one) => n + (one.by ? 0 : one.people ?? 0), 0)
    return { key, kind: kindOf(all[0]!), ...(all[0]!.title ? { of: all[0]!.title } : {}), people: known + strangers, times: all.reduce((n, one) => n + (one.many ?? 1), 0), since: Math.min(...all.map((one) => one.at)), last: lastOf(all[0]!), all }
  }).sort((a, z) => z.people - a.people || z.last - a.last)
}
/** "Uploads do not work for 3 people since 09:00", or how often it was, when nobody can say who. `at` writes a moment down. */
export function saysCause({ kind, of, people, times, since }: Omit<Cause, 'key' | 'all' | 'last'>, vi: boolean, at: (moment: number) => string): string {
  const t = (en: string, viet: string) => (vi ? viet : en), what = kind === 'upload' ? t('Uploads do not work', 'Không tải tệp lên được') : kind === 'sent' ? t('What customers send does not come in', 'Khách gửi mà không vào được') : kind === 'outside' ? t('A page for customers breaks', 'Trang cho khách bị lỗi') : kind === 'server' ? t('The server went wrong', 'Máy chủ gặp lỗi') : t(`${of ?? 'A page'} breaks`, `${of ?? 'Một trang'} bị lỗi`)
  const whom = people > 1 ? t(` for ${people} people`, ` với ${people} người`) : people === 1 ? t(' for 1 person', ' với 1 người') : '', often = !people && times > 1 ? t(`, ${times} times`, `, ${times} lần`) : ''
  return `${what}${whom}${often} ${t('since', 'từ')} ${at(since)}`
}
