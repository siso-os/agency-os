// origin: siso build. What of the shift desk waits for somebody: a field that is empty within the day, a handover nobody has read, and a shift that ends
// with something promised. Fetched only where there is an account.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/model.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { clockOf } from '../rota/say.ts'
import { zoneOf } from '../base/clock.ts'
import { boardOf, heldBy } from './fields.ts'
import { drafted, leftFor, overId, unread } from './over.ts'
import { leads } from './may.ts'
import { partNow, shiftsOf } from './shifts.ts'
import { shiftName } from './words.ts'

const LAST = 45 * 60_000, AHEAD = 12 * 3_600_000
export function asksOf(box: Box, lang: Lang, now = Date.now()): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), at = partNow(box, now), house = box.one('house', 'house'), shifts = shiftsOf(house)
  const holes = boardOf(box, at.day, now).filter((row) => leads(box, box.me, row.desk)).flatMap((row) => row.cells.filter((one) => one.open && one.at.from < now + AHEAD).map((one) => ({ ...one, desk: row.desk }))).sort((a, z) => a.at.from - z.at.from), first = holes[0]
  return [
    ...(first ? [{ id: `cover-open-${at.day}`, need: 'late' as const, at: first.at.from, title: holes.length === 1 ? t(`${first.desk.name} needs somebody: ${shiftName(shifts.find((one) => one.id === first.at.shift), lang)}`, `${first.desk.name} cần người trực: ${shiftName(shifts.find((one) => one.id === first.at.shift), lang)}`) : t(`${holes.length} accounts need somebody`, `${holes.length} chỗ trực còn thiếu người`), line: t(`From ${clockOf(first.at.from, zoneOf(box))}`, `Từ ${clockOf(first.at.from, zoneOf(box))}`), href: to('cover', at.day) }] : []),
    ...leftFor(box, box.me, at).filter((one) => unread(box, one, box.me, at).length).map((one): Ask => ({ id: one.id, at: one.sent!, by: one.from, title: t('A shift handed over to you', 'Bàn giao ca cho bạn'), line: t('Read what is open', 'Đọc những việc còn dở'), href: to('cover', 'me') })),
    ...(at.until - now < LAST && heldBy(box, at, box.me).length && !box.one('handover', overId(at.day, at.shift, box.me))?.sent && drafted(box, box.me, at, now).open.length ? [{ id: `cover-over-${at.day}-${at.shift}`, need: 'answer' as const, at: at.until, title: t('Your shift ends soon. Hand over', 'Ca của bạn sắp hết. Hãy bàn giao'), line: t(`Until ${clockOf(at.until, zoneOf(box))}`, `Đến ${clockOf(at.until, zoneOf(box))}`), href: to('cover', 'me', 'over') }] : []),
  ]
}
