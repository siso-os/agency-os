// The old system beside this one, day by day. No browser, no git, no network: it reads two files for each day and says whether the books agree.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const FILE = /^(legacy|agency-os)-(\d{4}-\d{2}-\d{2})\.json$/
const flat = (reports) => JSON.stringify(reports, (_, value) => (typeof value === 'bigint' ? String(value) : value), 2)
const signed = (n) => (n > 0n ? `+${n}` : String(n))

/** One line for each difference: which order or total, which figure, and both sides of it. */
export function says(one) {
  if (one.kind === 'missing_in_new') return `order ${one.orderId}: only in the old system (netRevenueVnd ${one.legacyNetVnd})`
  if (one.kind === 'extra_in_new') return `order ${one.orderId}: only in Agency OS (netRevenueVnd ${one.newNetVnd})`
  if (one.kind === 'stock_mismatch') return `stock ${one.sku}: old ${one.legacyQty}, Agency OS ${one.newQty} (${signed(one.deltaQty)})`
  return `${one.scope === 'order' ? `order ${one.orderId}` : 'day total'}: ${one.field} old ${one.legacyValue}, Agency OS ${one.newValue} (${signed(one.delta)})`
}

/** 0: ready to switch over. 1: a day differs or is missing. 3: every day so far agrees, and there are not enough of them yet. */
export async function shadow(args, src, now = Date.now()) {
  const { values: flags } = parseArgs({ args, options: { shadow: { type: 'string' }, days: { type: 'string' }, 'as-of': { type: 'string' }, json: { type: 'boolean' } } })
  if (!/^[1-9]\d{0,2}$/.test(flags.days ?? '')) throw new Error('Say how many matching days in a row are needed: --days 7')
  const rules = await import(pathToFileURL(join(src, 'shadow-sync/index.ts')).href)
  const folder = resolve(flags.shadow), needed = Number(flags.days), here = new Date(now)
  // The last day that is over, on this machine's clock. An old folder is therefore not ready, however well it matches.
  const asOf = rules.assertValidLocalDay(flags['as-of'] ?? rules.previousLocalDay([here.getFullYear(), String(here.getMonth() + 1).padStart(2, '0'), String(here.getDate()).padStart(2, '0')].join('-')))
  const days = [...new Set(readdirSync(folder).flatMap((name) => FILE.exec(name)?.[2] ?? []))].filter((day) => day <= asOf).sort()
  if (!days.length) throw new Error(`No legacy-YYYY-MM-DD.json or agency-os-YYYY-MM-DD.json up to ${asOf} in ${folder}`)
  const read = (side, source, day) => {
    const name = `${side}-${day}.json`, file = join(folder, name)
    if (!existsSync(file)) return undefined
    try {
      const one = rules.readLedger(readFileSync(file, 'utf8'), source)
      if (one.localDay !== day) throw new Error(`localDay is ${one.localDay}`)
      return one
    } catch (error) { throw new Error(`${name}: ${error.message}`) }
  }
  const pairs = days.map((day) => ({ day, old: read('legacy', 'legacy', day), ours: read('agency-os', 'agency_os', day) }))
  const businessId = (pairs[0].old ?? pairs[0].ours).businessId
  let state = rules.emptyShadowSyncState()
  for (const { day, old, ours } of pairs) {
    for (const one of [old, ours]) if (one && one.businessId !== businessId) throw new Error(`${day}: the files are of two businesses, ${businessId} and ${one.businessId}`)
    const planned = rules.scheduleShadowSyncRun(state, { businessId, localDay: day, scheduledAtMs: now }), key = planned.run.runKey
    state = rules.startShadowSyncRun(planned.state, key, now).state
    state = (old && ours ? rules.completeShadowSyncRun(state, key, rules.compareDailySnapshots(old, ours), now) : rules.failShadowSyncRun(state, key, `no ${old ? 'agency-os' : 'legacy'}-${day}.json`, now)).state
  }
  const runs = Object.values(state.runs).sort((a, z) => (a.localDay < z.localDay ? -1 : 1))
  const verdict = rules.evaluateCutoverReadiness({ businessId, requiredConsecutiveDays: needed, runs, asOfLocalDay: asOf })
  // Too few days is no fault. A day that differs, or a hole after the first day, is.
  const first = runs[0].localDay, window = new Set(verdict.windowDays.filter((day) => day >= first))
  const bad = [...window].filter((day) => runs.find((one) => one.localDay === day)?.status !== 'matched')
  const code = verdict.cutoverSafe ? 0 : bad.length || !window.size ? 1 : 3
  if (flags.json) return { code, out: flat({ ...verdict, days: runs.map((one) => ({ localDay: one.localDay, status: one.status, ...(one.lastError ? { why: one.lastError } : {}), ...(one.parityReport ? { report: one.parityReport } : {}) })) }) }
  const lines = runs.flatMap(({ localDay, status, lastError, parityReport: report }) => {
    if (!report) return [`${localDay}  FAILED  ${lastError}`]
    if (status === 'matched') return [`${localDay}  matches`]
    return [`${localDay}  DRIFT  ${report.discrepancies.length} differences`, ...report.discrepancies.map((one) => `  ${says(one)}`)]
  })
  const count = `${verdict.consecutiveCleanDays} of ${needed} matching days in a row up to ${asOf}`
  return { code, out: [...lines, verdict.cutoverSafe ? `READY: ${count}` : `NOT READY: ${count}`, ...(code === 1 ? verdict.blockingReasons.map((one) => `  ${one}`) : [])].join('\n') }
}
