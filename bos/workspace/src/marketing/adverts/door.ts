// Check permissions, hash and conflicts against current records, then commit all days and the receipt together.
import type { World } from '../../base/line.ts'
import type { Change } from '../../base/model.ts'
import { compareNames, suggest } from './suggest.ts'
import { ledger } from './ledger.ts'
import { creativeHealth } from './fatigue.ts'
import { mayImport, mayReview } from './access.ts'
import { planReport, planUndo } from './history.ts'
import { readFile } from './read.ts'

export async function advertCall(
  here: World,
  who: string,
  params: URLSearchParams,
  bytes: Uint8Array<ArrayBuffer> | null,
  save: (changes: Change[]) => Promise<boolean>,
): Promise<Response> {
  const denied = () => Response.json({ wrong: 'access' }, { status: 403 })
  if (params.has('creative')) {
    const report = compareNames(here, who)
    return report ? Response.json(report) : denied()
  }
  if (params.has('budget')) {
    const plan = suggest(here, who, params.get('budget') === '7' ? 7 : 14)
    return plan ? Response.json(plan) : denied()
  }
  if (params.has('health')) return mayReview(here, here.one('person', who)) ? Response.json(creativeHealth(here.all('advert'))) : denied()
  if (params.has('ledger')) {
    const get = (key: string) => params.get(key) ?? ''
    const since = get('since'), until = get('until'), model = get('model')
    if (![since, until].every(day => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))) || since > until) return denied()
    const report = ledger(here, who, { since, until, model: model === '7' || model === 'all' ? model : '30', period: get('period') === 'day' ? 'day' : 'month' })
    return report ? Response.json({ ...report, credits: undefined }) : denied()
  }
  if (!mayImport(here, here.one('person', who))) return denied()
  const undo = params.get('undo'), name = (params.get('file') || 'report').slice(0, 250)
  if (!undo && !bytes) return Response.json({ wrong: 'open' }, { status: 413 })
  const read = !undo && bytes ? await readFile(new File([bytes], name), here.one('house', 'house')!.currency, new Date().toISOString().slice(0, 10)) : null
  if (read && 'wrong' in read) return Response.json(read, { status: 422 })
  const plan = read ? planReport(here, who, read.report, { name, sha256: read.sha256 }) : planUndo(here, who, undo!)
  if ('wrong' in plan) return Response.json(plan, { status: 409 })
  if (plan.changes.length && !await save(plan.changes)) return Response.json({ wrong: 'approval' }, { status: 409 })
  const report = read?.report
  return Response.json({ took: plan.took, report: report && { from: report.from, until: report.until, rows: report.rows, unsure: report.unsure } })
}
