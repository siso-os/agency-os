// One file is one workspace transaction. Only days it changed belong to its undo.
import type { Box } from '../../base/box.ts'
import type { World } from '../../base/line.ts'
import { reportKey } from './identity.ts'
import { same } from '../../base/merge.ts'
import { newId, type Advert, type Change } from '../../base/model.ts'
import type { AdBatch } from '../kinds.ts'
import type { Report, Refused, Took } from './file.ts'

type Plan = { changes: Change[]; took: Took }
const empty = (): Plan => ({ changes: [], took: { made: 0, added: 0, changed: 0 } })
const edit = (by: string, at: number, of: 'advert' | 'adBatch', was: Advert | AdBatch | null, now: Advert | AdBatch | null): Change =>
  ({ by, at, of, item: (now ?? was)!.id, id: newId(), was, now })

function overlaps(a: Advert, b: Report['adverts'][number]) {
  const x = a.report, y = b.report
  if (!x || !y || !!x.item === !!y.item || (x.account && y.account && x.account !== y.account)) return false
  if (x.group && y.group ? x.group !== y.group : !x.campaign || x.campaign !== y.campaign) return false
  const days = new Set(a.days.map(one => one.day))
  return b.days.some(one => days.has(one.day))
}
export function planReport(here: World, by: string, report: Report, file?: { name: string; sha256: string }): Plan | Refused {
  const { changes, took } = empty(), edits: AdBatch['edits'] = [], batches = here.all('adBatch')
  if (file && batches.some(one => !one.undone && one.sha256 === file.sha256)) return { changes, took: { ...took, duplicate: true } }
  const { net, currency, from, until, rows } = report
  const existing = here.all('advert').filter(one => one.net === net), known = new Map(existing.filter(one => one.currency === currency).map(one => [reportKey(one), one]))
  const at = batches.reduce((time, one) => Math.max(time, one.at + 1), Date.now())
  for (const input of report.adverts) {
    if (net === 'google' && existing.some(one => overlaps(one, input))) return { wrong: 'overlap' }
    const was = known.get(reportKey(input)), all = new Map(was?.days.map(one => [one.day, one]))
    const days: AdBatch['edits'][number]['days'] = []
    for (const row of input.days) {
      const before = all.get(row.day), after = { ...before, ...row }
      if (same(before, after)) continue
      days.push({ before, after })
      if (before) took.changed++
      else took.added++
      all.set(row.day, after)
    }
    if (!days.length) continue
    const now = was ? { ...was, days: [...all.values()].sort((a, b) => a.day.localeCompare(b.day)) } : { ...input, by, at, currency, net, id: newId() }
    if (!was) took.made++
    changes.push(edit(by, at, 'advert', was ?? null, now))
    edits.push({ id: now.id, created: !was, days })
  }
  if (file && edits.length) changes.push(edit(by, at, 'adBatch', null, {
    id: newId(), by, at, source: 'file', file: file.name, sha256: file.sha256, net, platform: report.adverts[0]?.report?.platform,
    kind: report.adverts[0]?.report?.item ? 'product' : 'ad', from, until, rows, added: took.added, changed: took.changed, edits,
  }))
  return { changes, took }
}

/** Newest first, in one pass for the history list, even after a later import restored an earlier amount. */
export function blockedImports(here: World) {
  const blocked = new Set<string>(), touched = new Set<string>(), adverts = new Map(here.all('advert').map(one => [one.id, new Map(one.days.map(day => [day.day, day]))]))
  for (const file of here.all('adBatch').filter(one => !one.undone).sort((a,b) => b.at - a.at)) {
    for (const { id, days } of file.edits) for (const { after } of days) {
      const key = id + '/' + after.day
      if (touched.has(key) || !same(adverts.get(id)?.get(after.day), after)) blocked.add(file.id)
      touched.add(key)
    }
  }
  return blocked
}
export function planUndo(here: World, by: string, id: string): Plan | Refused {
  const batch = here.one('adBatch', id), plan = empty(), at = Date.now()
  if (!batch || batch.undone) return plan
  if (blockedImports(here).has(id)) return { wrong: 'blocked' }
  const imported = new Set(here.all('adBatch').flatMap(one => one.edits.filter(edit => edit.created).map(edit => edit.id)))
  for (const { id, days } of batch.edits) {
    const was = here.one('advert', id)
    if (!was) return { wrong: 'blocked' }
    const all = new Map(was.days.map(row => [row.day, row]))
    for (const { before, after } of days) {
      if (before) all.set(before.day, before)
      else all.delete(after.day)
    }
    const now = !all.size && imported.has(id) ? null : { ...was, days: [...all.values()] }
    plan.changes.push(edit(by, at, 'advert', was, now))
  }
  plan.changes.push(edit(by, at, 'adBatch', batch, { ...batch, undone: at, removedBy: by }))
  return plan
}
export function applyChanges(box: Box, changes: Change[]) {
  box.together(() => {
    for (const { of, item, now } of changes) {
      if (now) box.put(of, now)
      else box.drop(of, item)
    }
  })
}
