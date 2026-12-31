import { validReceipts } from './receipt-guard.ts'
import type { ServerHere } from '../base/server-kind.ts'
import type { Change, Haul, Row } from '../base/model.ts'
import { canSetFacts, missing } from './specs.ts'
import type { Offer } from './offers.ts'

// The server sees the actual starting value after concurrent edits have been merged. A receipt and the edit must travel together.
export function validOfferBatch(here: ServerHere, changes: Change[]) {
  if (!validReceipts(here,changes)) return false
  if (!changes.some(c => c.of === 'factOffer' || (c.of === 'haul' && (c.now as Haul)?.gaps))) return true
  const final = new Map(changes.filter(c => c.of === 'row').map(c => [c.item,c.now as Row | null]))
  for (const c of changes) {
    if (c.of === 'haul' && !c.was) {
      const run = c.now as Haul
      if (!run?.gaps) continue
      const actor = here.one('person',c.by)
      if (run.addedLabels && (!actor || !canSetFacts(here,actor))) return false
      if (!Array.isArray(run.lines) || !run.lines.length) return false
      for (const line of run.lines) {
        const before = here.one('row',line?.row), after = final.get(line?.row)
        if (!before || before.bin || !after || after.bin || before.table !== run.table || after.table !== run.table ||
          line.made || line.binned || !line.now || !Object.keys(line.now).length) return false
        for (const [id,value] of Object.entries(line.now)) {
          if (!missing(before.values[id]) || missing(value) || value !== after.values[id] || !missing(line.was?.[id])) return false
        }
      }
    }
    if (c.of !== 'factOffer') continue
    const o = c.now as Offer, d = o?.decision
    if (!d || d.state !== 'accepted') continue
    const before = here.one('row',o.row)?.values[o.field], after = final.get(o.row)?.values[o.field]
    if (o.undo?.kept) { if (before === o.value || (final.has(o.row) && after !== before)) return false }
    else if (!final.get(o.row) || (o.undo ? before !== o.value || after !== d.old : before !== d.old || after !== o.value)) return false
  }
  return true
}

/** Locked facts use the existing owner inbox. A report contains a reason, never contact details. */
export function validReport(here: ServerHere, report: Pick<import('../base/model.ts').Snag,'id'|'by'|'page'|'words'>) {
  if (!/^#\/goods\/[^/]+\/field:/.test(report.page)) return true
  const reason = report.words.trim()
  return reason.length >= 3 && reason.length <= 300 && !/@|(?:\d[\s.()+-]*){7}/.test(reason) &&
    !here.all('snag').some(s => s.id !== report.id && s.page === report.page && s.by === report.by && (s.state === 'on' || s.state === 'new'))
}
