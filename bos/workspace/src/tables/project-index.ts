// origin: siso build. A projection of the remarks already held by Box, never another store.
import { PROJECT_HEALTH, type ProjectHealth, type Remark } from '../base/model.ts'
export type Update = Remark & { health: ProjectHealth }

/** Same timestamp is common after reconnecting. All views agree on an order even then. */
export function updatesByRow(remarks: readonly Remark[]) {
  const rows = new Map<string, Update[]>(), seen = new Set<string>()
  for (const remark of remarks) {
    if (!remark.health || !PROJECT_HEALTH.includes(remark.health) || !Number.isFinite(new Date(remark.at).getTime()) || remark.under !== undefined || remark.on.of !== 'row' || typeof remark.words !== 'string' || !remark.words.trim() || seen.has(remark.id)) continue
    seen.add(remark.id)
    const items = rows.get(remark.on.id) ?? []
    items.push(remark as Update)
    rows.set(remark.on.id, items)
  }
  for (const items of rows.values()) items.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1))
  return rows
}

export function updateAge(at: number, now: number, vi: boolean) {
  const minutes = Math.floor((now - at) / 60_000)
  if (minutes < 1) return vi ? 'Vừa xong' : 'Just now'
  const [n, unit, vn] = minutes < 60 ? [minutes, 'minute', 'phút'] : minutes < 1440 ? [Math.floor(minutes / 60), 'hour', 'giờ'] : [Math.floor(minutes / 1440), 'day', 'ngày']
  return vi ? n + ' ' + vn + ' trước' : n + ' ' + unit + (n === 1 ? '' : 's') + ' ago'
}

/** Never reconstruct money from a project after the server has removed it from a saved update. */
export const figures = ({ projectFacts: facts }: Update) => facts && Array.isArray(facts.lines) ? [...facts.lines, facts.spent].filter(line => typeof line === 'string' && line).join(' · ') : ''
export const reason = (one: Update) => one.projectFacts?.only ? figures(one) || one.words : one.words
