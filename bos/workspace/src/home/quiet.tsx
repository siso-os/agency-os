// origin: siso build. Parts of the first page with nothing in them, one after the other, say so together in one line.
import type { HomeWidgetSpan } from '../home-board/index.ts'
import { Empty } from '../base/reading.tsx'
import { words } from '../base/words.ts'

export type Bare = 'today' | 'upcoming' | 'news'
const useT = words(
  { today: 'nothing in the calendar today', upcoming: 'nothing coming up', news: 'no news', and: 'and' },
  { today: 'hôm nay lịch trống', upcoming: 'chưa có việc sắp tới', news: 'chưa có tin mới', and: 'và' },
)
/** "Nothing in the calendar today, nothing coming up and no news." */
function clauses(parts: string[], and: string) {
  return parts.map((part, i) => {
    const words = i === 0 ? part.charAt(0).toLocaleUpperCase() + part.slice(1) : part
    return words + (i === parts.length - 1 ? '.' : i === parts.length - 2 ? ` ${and} ` : ', ')
  })
}
export const oneLine = (parts: string[], and: string) => clauses(parts, and).join('')
/** Neighbours that are bare come together. What draws nothing at all stands between no two. */
export function together<T extends { id: string }>(cards: readonly T[], bare: (id: string) => boolean): T[][] {
  const out: T[][] = []
  for (const one of cards) { const last = out.at(-1); if (last && bare(one.id) && bare(last[0]!.id)) last.push(one); else out.push([one]) }
  return out
}
/** Each phrase retains its widget identity and saved width. Arranging uses the full sections. */
export function Quiet({ of }: { of: { id: Bare; span: HomeWidgetSpan }[] }) {
  const t = useT(), parts = clauses(of.map(one => t[one.id]), t.and)
  return <section data-home-span="full" data-wide="" className="ws-home-quiet">
    <Empty>{of.map(({ id, span }, i) => <span key={id} data-home-widget={id} data-home-span={span}>{parts[i]}</span>)}</Empty>
  </section>
}
