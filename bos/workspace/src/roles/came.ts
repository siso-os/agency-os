// origin: siso build. The pages a newer workspace brings. Whoever works here finds the menu they know in the morning: a page that was not there
// yesterday is for the owners first, and one press on it shows it to everybody (roles/bar.tsx). A page of the business's own is nobody's news.
import type { Box } from '../base/box.ts'
import { GATHERED_PAGES } from '../base/gather-said.ts'
import { newId, type House } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { FEW, named } from '../own/block.ts'

/** What stands in the menu, as `all.tsx` has it (a test holds them together): the server cannot read that, it is drawn. */
export const PAGES = ['home', 'day', 'calls', 'xin', 'shop', 'tables', 'talk', 'story', 'agents', 'cash', 'yes', 'adverts', 'words', 'posts', 'people', 'company', ...GATHERED_PAGES]
/** A house as it begins: it knows them all. */
export const knowing = (house: House): House => ({ ...house, knows: house.knows ?? PAGES })
/** Once, when the server starts. One that wrote down what it has before (`knows`) learns what came since; one from before that is taken to know everything. */
export function arrive(box: Box, all = PAGES): string[] {
  const house = box.one('house', 'house'); if (!house) return []
  const came = house.knows ? all.filter((id) => !house.knows!.includes(id)) : []
  if (house.knows && !came.length) return []
  // A house that names what is on has these off, as it wants them; and what only few need is off for everybody.
  const shown = named(house) ? [] : came.filter((id) => !FEW.has(id)), vi = house.lang === 'vi', now = Date.now()
  box.together(() => {
    box.patch('house', 'house', { knows: all, ...(shown.length ? { trial: { ...Object.fromEntries(shown.map((id) => [id, []])), ...house.trial } } : {}) })
    if (came.length) for (const { id } of box.all('person').filter(isOwner)) box.put('notice', { id: newId(), to: id, by: '', at: now, on: { of: 'settings', id: 'places' },
      words: shown.length ? (vi ? `Bản cập nhật có thêm ${came.length} trang. Hiện chỉ chủ thấy: hãy thử trước, rồi cho mọi người xem.` : `The update brought ${came.length} new ${came.length === 1 ? 'page. Only owners see it: try it first, then show it' : 'pages. Only owners see them: try them first, then show them'} to everybody.`)
        : (vi ? `Bản cập nhật có thêm ${came.length} trang. Đang tắt, bật khi bạn muốn.` : `The update brought ${came.length} new ${came.length === 1 ? 'page. It is off until you turn it' : 'pages. They are off until you turn them'} on.`) })
  })
  return came
}
