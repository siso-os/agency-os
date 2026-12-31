// origin: siso build. Whether a backup is one: how old it is, how large against the ones before, whether it opens and somebody is in it. Pure.
import { DAY, HOUR, SECOND_LOOK } from './late.ts'

/** One copy that lies there. `broken`, `people`: what came of opening it; neither, it was not opened yet. */
export interface Copy { name: string; at: number; size: number; people?: number; rows?: number; things?: number; broken?: boolean }
export type CopyWrong = 'old' | 'small' | 'empty' | 'bare' | 'broken' | 'gone' | 'never'
/** What an owner is shown of a backup that is not good. `make`: this server can make one itself. */
export interface BadBackup { wrong: CopyWrong; since: number; make?: true }
/** What is wrong with it, after "The backup". */
export const COPY_SAYS: Readonly<Record<CopyWrong, [en: string, vi: string]>> = { old: ['The newest one is too old', 'Bản mới nhất đã quá cũ'], small: ['It is less than half as large as the ones before', 'Nhỏ hơn một nửa so với các bản trước'], empty: ['Nobody is in it', 'Không có ai trong đó'], bare: ['People are in it, and nothing they wrote', 'Có người trong đó, nhưng không có dữ liệu nào'], gone: ['There were copies, and now there are none', 'Trước đây có bản sao, giờ không còn bản nào'], broken: ['It does not open', 'Không mở được'], never: ['There is none yet. If this machine breaks, all of it is lost', 'Chưa có bản nào. Máy hỏng là mất hết'] }
/** The same where nothing stands before it, with what it means for whoever owns the place. */
export const COPY_COSTS: Readonly<Record<CopyWrong, [en: string, vi: string]>> = {
  never: ['None was ever made. If this machine breaks, all of it is lost.', 'Chưa tạo bản nào. Nếu máy hỏng, bạn sẽ mất hết dữ liệu.'],
  gone: ['There were copies, and now there are none. If this machine breaks, all of it is lost.', 'Các bản trước đây không còn nữa. Nếu máy hỏng, bạn sẽ mất hết dữ liệu.'],
  old: ['The newest one is too old. If this machine breaks, all that came after it is lost.', 'Bản mới nhất đã quá cũ. Nếu máy hỏng, bạn sẽ mất mọi thứ có sau đó.'],
  small: ['The newest one is less than half as large as the ones before. Much may be missing in it.', 'Bản mới nhất nhỏ hơn một nửa so với các bản trước. Có thể thiếu nhiều dữ liệu.'],
  empty: ['Nobody is in the newest one. The business cannot be brought back from it.', 'Bản mới nhất không có ai trong đó. Không thể khôi phục từ bản này.'],
  bare: ['Nothing that was written is in the newest one. The business cannot be brought back from it.', 'Bản mới nhất không có dữ liệu nào. Không thể khôi phục từ bản này.'],
  broken: ['The newest one does not open. The business cannot be brought back from it.', 'Không mở được bản mới nhất. Không thể khôi phục từ bản này.'],
}
/** `never`: the business is in use and nobody ever made a copy, here or in another place. `bare`: people are in it and none of the rows there were by then. `gone`: there were copies, and now the place is empty. `unread`: the place where they lie did not answer; what was true before still stands. */
export interface CopySaid { looked: number; /** When one was opened last. */ opened?: number; at?: number; size?: number; people?: number; rows?: number; things?: number; many: number; wrong?: CopyWrong; /** Found wrong for the first time then: it counts when a second look finds the same. */ doubt?: number; unread?: true; /** Where they are looked for, for whoever sets it up. */ place?: string }

const middle = (all: number[]) => { const some = [...all].sort((a, z) => a - z); return some[Math.floor((some.length - 1) / 2)]! }
/** A copy a day, and three hours for a slow night. Where they come less often, half as long again as they usually take. */
export function oldAfter(all: Pick<Copy, 'at'>[]): number {
  const times = all.map((one) => one.at).sort((a, z) => z - a).slice(0, 8), gaps = times.slice(1).map((at, n) => times[n]! - at)
  return gaps.length < 2 ? 27 * HOUR : Math.max(27 * HOUR, Math.min(45 * DAY, middle(gaps) * 1.5))
}
/** `rowsBy`: how many rows the business had when that copy was made, as far as can be said. */
export function judge(all: Copy[], now: number, rowsBy: (at: number) => number = () => 0): Omit<CopySaid, 'looked' | 'opened' | 'place'> {
  // One that says it is of tomorrow has a wrong clock: it is as new as now, and never hides the others.
  const some = all.map((one) => ({ ...one, at: Math.min(one.at, now) })).sort((a, z) => z.at - a.at || (a.name < z.name ? 1 : -1)), [last, ...before] = some
  if (!last) return { many: 0 }
  const sound = before.filter((one) => !one.broken && one.people !== 0).slice(0, 7), { at, size, people, rows, things } = last
  const wrong: CopyWrong | undefined = last.broken || !size ? 'broken' : people === 0 ? 'empty' : rows === 0 && rowsBy(at) > 0 ? 'bare' : sound.length && (size < sound[0]!.size / 2 || size < middle(sound.map((one) => one.size)) / 2) ? 'small' : now - at > oldAfter(some) ? 'old' : undefined
  return { many: some.length, at, size, ...(people === undefined ? {} : { people }), ...(rows === undefined ? {} : { rows }), ...(things === undefined ? {} : { things }), ...(wrong ? { wrong } : {}) }
}
/** What tells a business that is in use from one that only looks around: work was written on two different days since it was opened. */
export interface Used { since: number; days: string[] }
export const inUse = (used: Pick<Used, 'days'>) => used.days.length > 1
/** Since when it is in doubt: wrong for the first time, it counts when a look half a minute later finds the same. A place that does not answer
 *  answers nothing, so the doubt stays. Its age is no blip: the clock says it. */
export function doubtOf(wrong: CopyWrong | undefined, before: Pick<CopySaid, 'wrong' | 'doubt'>, now: number, unread = false): number | undefined {
  if (!wrong || wrong === 'old' || wrong === 'never') return undefined
  if (wrong !== before.wrong) return now
  if (before.doubt === undefined) return undefined
  return unread || now < before.doubt ? now : now - before.doubt >= SECOND_LOOK ? undefined : before.doubt
}
