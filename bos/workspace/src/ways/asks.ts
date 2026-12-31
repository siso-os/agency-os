// origin: siso build. What of How we do it waits for somebody, in the list of things to do.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { mayWrite } from './ways.ts'

export const waysAsks = (box: Box, lang: Lang): Ask[] => {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  const me = box.one('person', box.me)
  return box.all('amend').flatMap((one): Ask[] => {
    const doc = one.state === 'open' && one.by !== box.me ? box.one('doc', one.doc) : undefined
    return doc && mayWrite(box, me, doc) ? [{ id: one.id, at: one.at, by: one.by, title: t(`A change to ${doc.title}`, `Đề xuất sửa ${doc.title}`), line: one.note ?? '', href: to('ways', 'see', one.id) }] : []
  })
}
