// origin: siso build. What our letters ask of somebody: one that is written and waits for a person, or one that should have gone and cannot. Loaded when there is one.
import type { Box } from '../base/box.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Ask } from '../modules.tsx'
import { docFor, maySend, standOf, wrongLetter } from './letters.ts'

export function asksOf(here: Box, lang: Lang): Ask[] {
  const me = here.one('person', here.me), now = Date.now(), vi = lang === 'vi'; if (!me || !maySend(me)) return []
  return here.all('newsletter').flatMap((one): Ask[] => {
    const how = standOf(one), wrong = wrongLetter(here, one), title = docFor(here, one, lang)?.doc.title || one.slug, by = here.one('person', one.by), href = to('news', one.id)
    // An agent wrote it for whoever leads the agent: its words are done, and only a person sends.
    if (how === 'draft') return by?.agent && by.boss === me.id && !wrong ? [{ id: `news ${one.id}`, at: one.at, title: vi ? `Thư “${title}” đã viết xong` : `The letter “${title}” is written`, line: vi ? `${by.name} viết. Đọc rồi gửi` : `By ${by.name}. Read it and send it`, href }] : []
    return how === 'planned' && one.go!.by === me.id && one.go!.at < now && wrong ? [{ id: `news ${one.id}`, at: one.go!.at, title: vi ? `Thư “${title}” chưa gửi được` : `The letter “${title}” cannot go`, line: vi ? 'Còn chỗ phải viết nốt' : 'Something in it is not written yet', href }] : []
  })
}
