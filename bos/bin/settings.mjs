// The same SQLite store and change log as the server. Run with the app stopped.
// A first print is assembled next door and published in one rename.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { loadWork, resolveBusinessPlan } from './business-settings.mjs'

export async function applyFile(folder, input, scaffold, options = {}) {
  const fresh = !existsSync(join(folder, 'data/business.db'))
  // A first print needs every answer, whoever calls: nothing is guessed, and nothing is written when one is missing.
  // An update may leave answers out. A business printed before this rule has a file without them, and
  // settings-apply.ts keeps what it saved then, so holding the update to the full list would only lock it out.
  const plan = await resolveBusinessPlan(input, { ...options, requireComplete: fresh || options.requireComplete === true })
  const settings = plan.settings
  const { setUp } = await loadWork('hands/shape.ts'), { bare } = await loadWork('bare.ts')
  const { Box } = await loadWork('base/box.ts'), { NOWHERE } = await loadWork('hands/trial.ts')
  const { KINDS, newId } = await loadWork('base/model.ts'), { slim } = await loadWork('base/merge.ts')
  const { sqliteKeep, settingsKeep } = await loadWork('server/keep.ts')
  if (fresh && existsSync(folder) && readdirSync(folder).length) throw new Error('Choose an empty folder or a business with data/business.db.')
  let temp, keep
  try {
    let held, at = 0
    if (fresh) held = bare({ lang: plan.locale.lang, currency: plan.business.currency, zone: plan.locale.zone })
    else {
      keep = settingsKeep(join(folder, 'data'))
      const snapshot = await keep.all()
      held = snapshot.held
      at = snapshot.at
      if (!held.house?.[0]?.settings) throw new Error('This database was not printed from settings.')
    }
    const box = new Box(NOWHERE, held), changes = []
    box.heed(step => changes.push(...step))
    const message = setUp(box, settings)
    if (!changes.length) return message
    if (fresh) {
      mkdirSync(dirname(folder), { recursive: true })
      temp = mkdtempSync(join(dirname(folder), '.settings-'))
      scaffold(temp, plan.scaffoldOptions)
    }
    keep ??= sqliteKeep(join(temp ?? folder, 'data'))
    if (!keep.writersOpen()) throw new Error('The business is closed for updates.')
    const edits = fresh ? KINDS.flatMap(of => box.all(of).map(now => ({
      id: newId(), of, item: now.id, was: null, now, by: box.me, at: Date.now(),
    }))) : changes
    await keep.write(edits.map((edit, i) => ({ ...edit, ...slim(edit.was, edit.now), n: at + i + 1, whole: edit.now })), run => {
      if (Number([...run('SELECT MAX(n) AS n FROM log')][0].n ?? 0) !== at) throw new Error('Business changed during print. Reapply the file.')
    })
    await keep.close()
    keep = undefined
    if (temp) renameSync(temp, folder)
    return message
  } finally {
    await keep?.close()
    if (temp) rmSync(temp, { recursive: true, force: true })
  }
}
