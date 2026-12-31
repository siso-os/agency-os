// origin: siso build. A person picks a colleague, previews the message and sends once. Direct chat membership is fixed.
import type { Box } from '../base/box.ts'
import type { Lang, Person } from '../base/model.ts'
import { pageOn } from '../roles/api.ts'
import { allows, limitsOf, seesCell } from '../roles/api.ts'
import { directRoom, sayIn } from '../talk/api.ts'
import { figures, reason } from './project-index.ts'
import { groups, labels, projects, staff, type Project } from './weekly.ts'

const moneyIn = (p: Project) => p.group !== 'stale' && !!p.latest?.projectFacts?.spent
export function canShare(box: Box, person: Person | undefined, all: Project[]) {
  if (!staff(person) || person.id === box.me || !all.length || !pageOn(box, 'tables', person) || !pageOn(box, 'talk', person)) return false
  const limits = limitsOf(box, person)
  return all.every(p => allows(box, limits, 'row', p.row, (of, item) => !!box.one(of, item.id))
    && (!moneyIn(p) || ['spent', 'budget'].every(key => seesCell(box, limits, 'projects', key, p.row))))
}
export function messageFor(all: Project[], lang: Lang) {
  const t = labels[lang], lines = [t.title]
  for (const group of groups) {
    const rows = all.filter(p => p.group === group)
    if (!rows.length) continue
    if (group === 'stale' || group === 'new') { lines.push('', t[group] + ': ' + rows.map(p => p.name).join(', ')); continue }
    lines.push('', t[group])
    for (const { name, latest } of rows) {
      if (!latest) continue
      lines.push('• ' + name + ' — ' + reason(latest).replace(/\s+/g, ' '))
      if (!latest.projectFacts?.only && figures(latest)) lines.push('  ' + figures(latest))
    }
  }
  return lines.join('\n').replaceAll('@[', '@ [')
}
export function sendWeek(box: Box, id: string, preview: string, lang: Lang) {
  const all = projects(box, Date.now())
  if (box.still || !pageOn(box, 'talk') || !canShare(box, box.one('person', id), all) || preview !== messageFor(all, lang)) return
  const room = directRoom(box, id), costs = all.filter(moneyIn).map(p => p.row.id)
  return sayIn(box, room, preview, undefined, undefined, { projectWeek: all.map(p => p.row.id), ...(costs.length ? { projectSpend: costs } : {}) })
}
