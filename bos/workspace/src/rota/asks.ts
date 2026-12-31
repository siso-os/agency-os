// origin: siso build. What of the rota waits for somebody. Small, because Home asks it on the first page.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Duty, Lang } from '../base/model.ts'
import { to } from '../base/words.ts'
import { wall, zoneOf } from '../calendar/times.ts'
import type { Ask } from '../modules.tsx'
import { waitsGive } from './word.ts'

/** Given away and taken, or given up: whoever plans has the last word. */
export const gives = (box: Box): Duty[] => box.all('duty').filter((one) => one.give && one.told && one.end > Date.now() && (one.give.taker ?? one.give.cant) && waitsGive(box, one).includes(box.me))
/** The day and the hours, on the clock of the house. */
export function saysShift(box: Box, { start, end }: { start: number; end: number }, lang: Lang): string {
  const zone = zoneOf(box), time = (at: number) => new Date(wall(at, zone)).toISOString().slice(11, 16)
  return `${new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(wall(start, zone))}, ${time(start)} – ${time(end)}`
}

export function rotaAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  return gives(box).map((one): Ask => {
    const give = one.give!, name = (id?: string) => called(box.one('person', id))
    return {
      id: one.id,
      at: give.at,
      by: give.taker ?? give.by,
      title: give.taker ? (give.by ? t(`Take over from ${name(give.by)}`, `Làm thay ${name(give.by)}`) : t('Take an open shift', 'Nhận ca trống')) : t('Cannot come', 'Không đi được'),
      line: [saysShift(box, one.told!, lang), box.one('post', one.told!.post)?.name, give.why].filter(Boolean).join(' · '),
      href: to('rota', 'at', one.id),
      ...(give.taker ? { yes: { label: t('Yes', 'Đồng ý'), run: () => import('./acts.ts').then((acts) => { acts.agree(box, one.id) }) }, no: { label: t('No', 'Không'), run: () => import('./acts.ts').then((acts) => { acts.decline(box, one.id) }) } } : {}),
    }
  })
}
