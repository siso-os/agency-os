// origin: siso build. What happened in the made-up company before now: told backwards from where each thing stands, so the last step
// always ends at what the page shows.
import type { Change, Deed, Held, Row, Table } from './base/model.ts'

const HOUR = 3_600_000, MINUTE = 60_000
/** What agents did that stands: their edits are kept with the deed. */
const later = (deeds: Deed[]) => deeds.flatMap((one) => (one.state === 'done' ? one.changes : []))

function projects(rows: Row[], late: Change[]): Change[] {
  const out: Change[] = [], now = Date.now()
  for (const row of rows) {
    if (row.table !== 'projects') continue
    let values = (late.find((one) => one.of === 'row' && one.item === row.id)?.was as Row | undefined)?.values ?? row.values, n = 0
    const { done, spent, budget, until, state } = values as { done: number; spent: number; budget: number; until: string; state: string }, who = ((values.who as string[] | undefined) ?? [])[0] ?? 'priya'
    const step = (hours: number, by: string, was: Record<string, unknown>) => { const at = now - hours * HOUR; out.push({ id: `past-${row.id}-${n++}`, of: 'row', item: row.id, by, at, was: { ...row, values: { ...values, ...was } }, now: { ...row, values } }); values = { ...values, ...was } }
    if (spent) step(27, 'tom', { spent: Math.round(spent * .86 / 50) * 50 })
    if (done > 20) step(51, who, { done: done - 13 })
    if (until) {
      const sooner = new Date(`${until}T12:00`); sooner.setDate(sooner.getDate() - 14)
      step(98, 'priya', { until: sooner.toISOString().slice(0, 10), budget: Math.round(budget * .8 / 500) * 500 })
    }
    if (state !== 'idea') step(170, 'priya', { state: 'idea', done: 0 })
    out.push({ id: `past-${row.id}-made`, of: 'row', item: row.id, by: 'priya', at: row.made ?? now - 700 * HOUR, was: null, now: { ...row, values } })
  }
  return out
}
/** A task or a company was one step less far until somebody had it last. */
function moves(rows: Row[], tables: Table[], late: Change[]): Change[] {
  const touched = new Set(late.map((one) => one.item))
  return rows.flatMap((row): Change[] => {
    const field = tables.find((one) => one.id === row.table)?.fields.find((one) => one.type === 'choice' && (one.id === 'state' || one.id === 'stage')), options = field?.options ?? [], at = options.findIndex((one) => one.id === row.values[field?.id ?? ''])
    if (row.table === 'projects' || at < 1 || touched.has(row.id) || row.at - row.made < 10 * MINUTE) return []
    return [{ id: `past-${row.id}-moved`, of: 'row', item: row.id, by: row.by, at: row.at, was: { ...row, values: { ...row.values, [field!.id]: options[at - 1]!.id } }, now: row }]
  })
}
/** Drawn a few shapes at a time, by whoever had it. */
function drawn(boards: NonNullable<Held['board']>): Change[] {
  return boards.flatMap((one) => {
    const ids = Object.keys(one.drawn), first = Math.floor(ids.length * .3), STEPS = 14, out: Change[] = []
    let had = Object.fromEntries(ids.slice(0, first).map((id) => [id, one.drawn[id]!]))
    for (let n = 1; n <= STEPS; n++) {
      const next = Object.fromEntries(ids.slice(0, Math.round(first + ((ids.length - first) * n) / STEPS)).map((id) => [id, one.drawn[id]!]))
      if (Object.keys(next).length > Object.keys(had).length) out.push({ id: `past-${one.id}-${n}`, of: 'board', item: one.id, by: one.by, at: one.at - (STEPS - n) * 7 * MINUTE, was: { drawn: had } as unknown as Change['was'], now: { drawn: next } as unknown as Change['now'] })
      had = next
    }
    return out
  })
}
/** A job as it went on, line by line. */
const worked = (jobs: NonNullable<Held['job']>): Change[] => jobs.flatMap((one) => one.lines.map((line, n): Change => {
  const last = n === one.lines.length - 1, was = { lines: one.lines.slice(0, n), state: n ? 'running' : 'waiting' }, now = { lines: one.lines.slice(0, n + 1), state: last ? one.state : 'running' }
  return { id: `past-${one.id}-${line.id}`, of: 'job', item: one.id, by: last && one.state === 'done' ? one.agent : one.by, at: Math.max(line.at, one.at + 1), was: was as unknown as Change['was'], now: now as unknown as Change['now'] }
}))
const paid = (bills: NonNullable<Held['bill']>): Change[] => bills.flatMap((one) => (one.state === 'sent' || one.state === 'paid' ? [{ id: `past-${one.id}`, of: 'bill' as const, item: one.id, by: one.by, at: one.at, was: { state: one.state === 'paid' ? 'sent' : 'draft', ...(one.state === 'paid' ? { paid: undefined } : {}) } as unknown as Change['was'], now: { state: one.state, ...(one.state === 'paid' ? { paid: one.paid } : {}) } as unknown as Change['now'] }] : []))

/** Who waited for whom, after each thing said with a customer. */
function talked(threads: NonNullable<Held['thread']>, turns: NonNullable<Held['turn']>): Change[] {
  return threads.flatMap((one) => {
    const said = turns.filter((turn) => turn.thread === one.id && turn.way !== 'note').sort((a, z) => a.at - z.at), after = said.map((turn, n) => {
      const back = said.slice(0, n + 1), heard = back.findLast((each) => each.way === 'in')?.at, since = turn.way === 'in' ? back.slice(back.findLastIndex((each) => each.way === 'out') + 1)[0]!.at : undefined
      return { state: since ? 'open' : 'waiting', at: turn.at, since, heard, until: undefined as number | undefined }
    }), last = { state: one.state, at: one.at, since: one.since, heard: one.heard, until: one.until }
    return said.slice(1).map((turn, n): Change => ({ id: `past-${one.id}-${turn.id}`, of: 'thread', item: one.id, by: turn.by, at: turn.at, was: after[n] as unknown as Change['was'], now: (n === said.length - 2 ? last : after[n + 1]) as unknown as Change['now'] }))
  })
}
export function pasts({ row = [], table = [], board = [], job = [], bill = [], thread = [], turn = [] }: Held, deeds: Deed[]): Change[] {
  const late = later(deeds)
  return [...late, ...projects(row, late), ...moves(row, table, late), ...drawn(board), ...worked(job), ...paid(bill), ...talked(thread, turn)]
}
