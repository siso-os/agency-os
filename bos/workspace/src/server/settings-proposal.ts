// A helper submits only a file. Review it inside the serialized write, after
// authorization, without ever putting the private plan into the helper's box.
import type { Box } from '../base/box.ts'
import type { Change, Deed, Row } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { onto, same } from '../base/merge.ts'
import { Wrong } from '../hands/names.ts'
import { applySettings } from '../hands/settings-apply.ts'
import { isCount } from '../stock/stock.ts'
import { trial } from '../hands/trial.ts'
import type { Answered } from './sight.ts'

function preview(box: Box, deed: Deed) {
  const file = deed.settingsRequest!.file
  const { on, step } = trial(box, deed.by)
  try {
    const report = applySettings(on, file, deed.at)
    const changes = step()
    // A new stock row is stamped by Box.put. Use the review timestamp on
    // both passes. A different quantity, date or existing count still conflicts.
    for (const c of changes) {
      if (c.of !== 'row' || c.was || !c.now) continue
      const row = c.now as Row, field = on.one('table', row.table)?.stock?.field
      const count = field && row.values[field]
      if (field && isCount(count)) row.values[field] = { ...count, at: deed.at }
    }
    return { changes, report }
  } catch (error) {
    if (!(error instanceof Wrong)) throw error
    return { changes: [], report: error.message }
  }
}

// An insert has no previous side, so the full record and its log entry agree.
export function planSettings(box: Box, steps: (Change & { whole: Change['now'] })[]) {
  for (const change of steps) {
    if (change.of !== 'deed' || change.was || !change.whole) continue
    const deed = change.whole as Deed
    if (!deed.settingsRequest || deed.tool !== 'set_up' || deed.state !== 'asks' || deed.to !== 'owner') continue
    const { changes, report } = preview(box, deed)
    change.now = change.whole = { ...deed, changes, settingsRequest: { file: deed.settingsRequest.file, report } }
  }
}

// Even a stale browser may say yes. Compare the reviewed plan, a fresh plan,
// and the submitted edits. Never accept just the subset a stale tab could lay.
export function reviewSettings(box: Box, who: string, asked: Change[], answers: Answered[]): string | undefined {
  for (const { deed, back } of answers) {
    if (back || !deed.settingsRequest) continue
    if (!isOwner(box.one('person', who))) return 'Only an owner may approve business settings.'
    const { changes, report } = preview(box, deed)
    if (!changes.length) return report
    const actual = asked.filter(c => c.of !== 'deed')
    for (const c of changes) {
      const match = (edit: Change) => edit.item === c.item && edit.of === c.of
      const reviewed = deed.changes.find(match), sent = actual.find(match)
      if (!reviewed || !sent || !same(reviewed.was, c.was) || !same(reviewed.now, c.now) || !same(onto(sent.was, sent.now, c.was), c.now)) {
        return c.of + '.' + c.item + ' changed since review. Submit the settings again.'
      }
    }
    if (changes.length !== deed.changes.length || actual.length !== changes.length) return 'The settings edits changed since review. Submit the settings again.'
  }
}
