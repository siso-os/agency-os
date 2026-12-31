// origin: siso build. A check-in is a view of the current project, never a scheduled write or a notification per visit.
import type { Box } from '../base/box.ts'
import { DAY, dayIn, fromWall, wallOf, zoneOf } from '../base/clock.ts'
import { rowName } from '../base/links.ts'
import { PROJECT_HEALTH, type Person, type Row } from '../base/model.ts'
import { to } from '../base/words.ts'
import { isDone } from '../fields/api.ts'
import { whoOf } from '../mine/api.ts'
import type { Ask } from '../modules.tsx'
import { allows, limitsOf, seesCell, stopped } from '../roles/api.ts'
import { updatesByRow, type Update } from './project-index.ts'

export const labels = {
  en: { 'on-track': 'On track', 'at-risk': 'At risk', 'off-track': 'Off track', stale: 'No word for over 14 days', new: 'No update yet', title: 'This week’s projects' },
  vi: { 'on-track': 'Đúng tiến độ', 'at-risk': 'Có nguy cơ trễ', 'off-track': 'Chậm tiến độ', stale: 'Hơn 14 ngày chưa cập nhật', new: 'Chưa có cập nhật', title: 'Dự án tuần này' },
}
export const weeklyHref = (...parts: string[]) => to('tables', 'projects', 'weekly', ...parts)
export const staff = (me?: Person): me is Person => !!me && !me.agent && !me.left && !me.talent && me.access !== 'guest'
export const groups = ['off-track', 'at-risk', 'on-track', 'stale', 'new'] as const
export type Project = { row: Row; name: string; latest?: Update; group: typeof groups[number]; lead: boolean; /** Who wrote it, or who is to. */ who: string[] }
export function projects(box: Box, now: number, asking = false): Project[] {
  const me = box.one('person', box.me), table = box.one('table', 'projects')
  if (!table || !staff(me)) return []
  const limits = limitsOf(box, me), who = whoOf(table), entries = updatesByRow(box.all('remark'))
  const all: Project[] = []
  for (const row of box.all('row')) {
    if (row.table !== table.id || row.bin || row.erased || isDone(table, row) || !allows(box, limits, 'row', row, (of, item) => !!box.one(of, item.id))) continue
    const people = who && row.values[who.id]
    const lead = !!who && Array.isArray(people) && people[0] === me.id && seesCell(box, limits, table.id, who.id, row)
      && !box.still && !stopped(box, me, limits, 'row', row, row, () => true)
    if (asking && !lead) continue
    const latest = entries.get(row.id)?.[0], stale = now - (latest?.at ?? row.made) > 14 * DAY
    all.push({ row, name: rowName(box, row.id), latest, group: stale ? 'stale' : latest?.health ?? 'new', lead, who: latest ? [latest.by] : who && Array.isArray(people) && seesCell(box, limits, table.id, who.id, row) ? people.slice(0, 1) as string[] : [] })
  }
  return all.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || a.row.order - b.row.order)
}
export function weeklyAsks(box: Box, lang: 'en' | 'vi', now = Date.now()): Ask[] {
  const schedule = box.one('house', 'house')?.projectAsk
  if (schedule?.off || !box.one('table', 'projects')) return []
  const zone = zoneOf(box), day = dayIn(now, zone), midnight = wallOf(day)
  if (new Date(midnight).getUTCDay() !== (schedule?.day ?? 5)) return []
  const at = fromWall(midnight, zone)
  return projects(box, now, true).filter(p => !p.latest || p.latest.at < at).map(({ row, name }) => ({
    id: 'project-week ' + day + ' ' + row.id, at, by: box.me, need: 'rest', href: weeklyHref(row.id),
    title: name + (lang === 'vi' ? ' tiến triển thế nào?' : ': how is it going?'),
    choices: PROJECT_HEALTH.map(value => ({ label: labels[lang][value], href: weeklyHref(row.id, value) })),
  }))
}
