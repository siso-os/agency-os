// origin: siso build. What of Wins waits for somebody, in the list of things to do.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { answers } from '../base/line.ts'
import { dayAt } from '../fields/values.ts'
import { comingOn } from './road.ts'

export const winsAsks = (box: Box, lang: Lang): Ask[] => {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  return comingOn(box, 14, 7).filter(({ person, step, done }) => !done && !!step.gives && answers(box, person.id, 'off').includes(box.me)).map(({ person, step, in: far }): Ask => ({
    id: `step ${person.id} ${step.id}`,
    need: 'rest',
    at: dayAt(step.on),
    by: person.id,
    title: `${called(person)}: ${step.name} ${t('here', 'ở đây')}`,
    line: `${far > 0 ? (far === 1 ? t('Tomorrow', 'Ngày mai') : t(`In ${far} days`, `Còn ${far} ngày`)) : far ? t(`${-far} days ago`, `${-far} ngày trước`) : t('Today', 'Hôm nay')}. ${step.gives}`,
    href: to('wins', 'road'),
    yes: { label: t('It is arranged', 'Đã chuẩn bị xong'), run: () => box.patch('person', person.id, { gifts: { ...person.gifts, [step.id]: Date.now() } }) },
  }))
}
