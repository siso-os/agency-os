// origin: siso build. What Checklists puts on Home and phone badges. Loaded lazily via `asks-late.ts`.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { hrefOf } from '../base/links.ts'
import { go, to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { openTalk } from '../people/talks.ts'
import { dayAt } from '../fields/values.ts'
import { doneIn, isLate, roundsNow } from './rounds.ts'

export function checksAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  return roundsNow(box).filter(({ list, round }) => !round.done && (round.who === box.me || list.who.includes(box.me))).map(({ list, round }): Ask => {
    const other = list.page ? box.one('person', list.only?.find((id) => id !== box.me)) : undefined
    return other
      ? { id: round.id, at: dayAt(round.day), by: other.id, title: t('Time to talk', 'Đến lúc nói chuyện'), line: list.name, href: to('docs', list.page), yes: { label: t('Begin', 'Bắt đầu'), opens: true, run: () => go('docs', openTalk(box, other.id, lang).id) } }
      : { id: round.id, need: isLate(list, round) ? 'late' : 'rest', at: dayAt(round.day), title: list.name, line: `${doneIn(round)}/${round.steps.length}${list.time ? ` · ${isLate(list, round) ? t('Late, by', 'Trễ, trước') : t('by', 'trước')} ${list.time}` : ''}`, href: hrefOf(box, { of: 'round', id: round.id }) }
  })
}
