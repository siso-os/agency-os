// origin: siso build. What the help centre asks a person: something is looked for again and again, and no answer is written.
import type { Box } from '../base/box.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Ask } from '../modules.tsx'
import { asked } from './pages.ts'

/** So often it was looked for in vain before somebody is asked, and so long ago at most. */
const OFTEN = 3, LATELY = 30 * 86_400_000
export function asksOf(box: Box, lang: Lang): Ask[] {
  const me = box.one('person', box.me), mine = me?.access === 'owner' || box.all('helppage').some((one) => one.by === box.me)
  return !mine || me?.agent ? [] : asked(box).filter((one) => one.n >= OFTEN && Date.now() - one.at < LATELY).slice(0, 2).map((one): Ask => ({ id: `help ${one.id}`, at: one.at, title: lang === 'vi' ? `Khách tìm “${one.words}” mà chưa có bài` : `Customers look for “${one.words}” and find nothing`, line: lang === 'vi' ? `${one.n} lần trong trung tâm trợ giúp` : `${one.n} times in the help centre`, href: to('help', 'missing') }))
}
