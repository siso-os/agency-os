// origin: siso build. A page that a few see at first: the owners, then whom they choose, then everybody. The others keep the one they know.
import type { Box } from '../base/box.ts'
import type { House } from '../base/model.ts'
import type { World } from '../base/line.ts'

/** From now on these see it (people and roles), or everybody (`null`). */
export function shownTo(box: Box, id: string, who: string[] | null): void {
  const { [id]: _, ...rest } = box.one('house', 'house')!.trial ?? {}, next = who ? { ...rest, [id]: who } : rest
  box.patch('house', 'house', { trial: Object.keys(next).length ? next : undefined })
}
export function firstWords(here: World, chosen: string[], lang: House['lang']): { who: string; line: string } {
  const names = chosen.flatMap((id) => (here.one('person', id) ?? here.one('role', id))?.name ?? []), vi = lang === 'vi', some = names.length > 3 ? [...names.slice(0, 2), vi ? `${names.length - 2} nữa` : `${names.length - 2} more`] : names, said = some.length > 1 ? `${some.slice(0, -1).join(', ')} ${vi ? 'và' : 'and'} ${some.at(-1)}` : some[0]
  return said ? { who: vi ? `Chủ và ${said} thấy trang này` : `Owners and ${said} see this page`, line: vi ? 'Những người khác chưa thấy.' : 'Nobody else does yet.' } : { who: vi ? 'Chỉ chủ thấy trang này' : 'Only owners see this page', line: vi ? 'Hãy thử trước, rồi cho người khác xem.' : 'Try it first, then show it to others.' }
}
