// origin: siso build. What a bill that repeats asks a person: it rests because the ones before it were not paid, and nobody has said what now.
import type { Box } from '../base/box.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Ask } from '../modules.tsx'

export function asksOf(box: Box, lang: Lang): Ask[] {
  const owner = box.one('person', box.me)?.access === 'owner'
  return box.all('repeat').flatMap((one): Ask[] => {
    const last = one.steps.at(-1), begun = box.one('person', one.by), whose = begun && !begun.left && !begun.agent ? one.by === box.me : owner
    if (one.state !== 'rest' || !last || !whose || box.one('person', last.by)) return []
    return [{ id: `repeat ${one.id} ${last.at}`, at: last.at, title: lang === 'vi' ? `Hoá đơn định kỳ của ${one.who} đang tạm nghỉ` : `The bills of ${one.who} rest`, line: last.why ?? '', href: to('repeats', one.id) }]
  })
}
