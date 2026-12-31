// origin: siso build. Two pages that become one have one wall. Whoever could not know of the one must not read it on the other, so the page that stays gets the stricter
// of the two, and a share that was agreed comes along. That changes what the other customer pays and who finds them, so whoever joins them is asked. Pure.
import type { Buyer, Change, Lang, Row } from '../base/model.ts'
import { after } from '../debts/limit.ts'
import { isOwner } from '../base/line.ts'
import { buyerOf, groupIds, groupsIn, type Here } from './price.ts'

/** Which roles know of them, beside the owners; nothing where everybody does. */
export function knows(here: Here, row: string): Set<string> | undefined {
  const lists = groupIds(here, row).flatMap((id) => { const hush = groupsIn(here).find((one) => one.id === id)?.hush; return hush ? [hush] : [] }); return lists.length ? new Set(lists[0]!.filter((role) => lists.every((one) => one.includes(role)))) : undefined
}
/** Is the first wall as high as the second, or higher? */
const holds = (a: Set<string> | undefined, z: Set<string> | undefined) => !z || (!!a && [...a].every((role) => z.has(role)))
export interface Walls { /** What the page that stays gets. */ group?: string; partner?: Buyer['partner']; /** One of them is hidden and will be all of it. */ hides?: 'keep' | 'gone'; /** They cannot be one: neither wall holds what the other does, both have a share of their own, or it is for an owner to say. */ stop?: 'walls' | 'partners' | 'owner' }
/** What it means to put `gone` into `keep`. Nothing at all where neither is hidden and nobody has a share. */
export function wallsOf(here: Here, keep: string, gone: string, me?: string): Walls {
  const a = knows(here, keep), z = knows(here, gone), own = buyerOf(here, keep)?.partner, theirs = buyerOf(here, gone)?.partner, partner = theirs && !own ? theirs : undefined
  if (theirs && own && (theirs.bps !== own.bps || theirs.until !== own.until || JSON.stringify(theirs.before) !== JSON.stringify(own.before))) return { stop: 'partners' }
  const group = holds(a, z) ? undefined : holds(z, a) ? groupIds(here, gone).find((id) => { const hush = groupsIn(here).find((one) => one.id === id)?.hush; return !!hush && hush.every((role) => z!.has(role)) }) : undefined
  if (!holds(a, z) && !group) return { stop: 'walls' }
  if ((group || partner) && me !== undefined && !isOwner(here.one('person', me))) return { stop: 'owner' }
  return { ...(group ? { group } : {}), ...(partner ? { partner } : {}), ...(group ? { hides: 'keep' as const } : a && !holds(z, a) ? { hides: 'gone' as const } : {}) }
}
/** Does this step put somebody hidden into a page that more people see, or lose the share that was agreed with them? */
export function wrongJoin(here: Here, changes: Pick<Change, 'of' | 'item' | 'was' | 'now'>[]): 'open' | 'share' | undefined {
  for (const { of, item, was, now } of changes) {
    const to = of === 'row' && !(was as Row | null)?.joined ? (now as Row | null)?.joined?.to : undefined; if (!to) continue
    const next = after(here, changes), partner = buyerOf(here, item)?.partner; if (!holds(knows(next, to), knows(here, item))) return 'open'
    if (partner && partner.until === undefined && !buyerOf(next, to)?.partner) return 'share'
  }
}
const SAYS = {
  walls: ['Different people know of each of them, so one page would show somebody too much. Put them in the same price group first.', 'Mỗi khách do những người khác nhau được xem, nên gộp lại sẽ lộ thông tin. Hãy đưa về cùng nhóm giá trước.'],
  partners: ['Both send you customers, each for a share of their own. End one of the two agreements first.', 'Cả hai đều có mức chia riêng khi giới thiệu khách. Hãy kết thúc một thoả thuận trước.'],
  owner: ['One of them is known to a few only, or has a share agreed with an owner. An owner has to join them.', 'Một trong hai chỉ vài người được biết, hoặc có mức chia do chủ thoả thuận. Chủ phải là người gộp.'],
  open: ['They are known to a few only, and that page is open to more. The page that stays has to be hidden as well.', 'Khách này chỉ vài người được biết, còn trang kia nhiều người xem được. Trang giữ lại cũng phải được ẩn.'],
  share: ['A share is agreed with them. It has to come along to the page that stays.', 'Đã thoả thuận phần chia với khách này. Phần chia phải chuyển sang trang giữ lại.'],
} as const
export const wallSays = (no: keyof typeof SAYS, lang: Lang) => SAYS[no][lang === 'vi' ? 1 : 0]
