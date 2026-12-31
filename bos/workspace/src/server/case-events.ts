// origin: siso build. Only identifiers and timestamps cross into this index.
// Subscriptions and incoming events commit with the edits they describe.
import type { World } from '../base/line.ts'
import type { Bill, Change, Ran, Turn } from '../base/model.ts'
import type { Wake } from '../rules/run.ts'
import type { Run } from './sql.ts'

type Hit = { targets: Wake[]; change?: Change }
const topic = (kind: string, id: string) => JSON.stringify([kind, id])
const reply = (thread: string, to = '') => JSON.stringify(['reply', thread, to])
function subjects(box: World, ran: Ran) {
  const frame = ran.cursor?.at(-1), on = frame?.on ?? ran.on
  const topics = new Set([topic('rule', ran.rule)])
  for (const subject of [on, ran.on]) if (subject) topics.add(topic(subject.of, subject.id))
  const bill = ran.fire?.facts.bill_id
  if (bill) topics.add(topic('bill', bill))
  const event = ran.wait?.event
  if (event?.is === 'job') topics.add(topic('job', event.id))
  const order = on?.of === 'order' ? box.one('order', on.id) : undefined
  const thread = on?.of === 'thread' ? on.id : order?.thread ?? order?.placed?.thread
  const row = on?.of === 'row' ? on.id : order?.row
  if (thread) topics.add(topic('thread', thread))
  if (row) topics.add(topic('stop', row))
  if (event?.is === 'answer') {
    // A reply to a particular outbound turn outranks a shared customer or thread.
    const sent = ran.did.findLast(d => d.do === 'write' && d.made?.of === 'thread' && d.state === 'done')
    const to = sent ? ran.id + '.' + sent.path : ran.fire?.facts.turn_id
    const channel = sent?.made?.id ?? thread ?? ran.fire?.facts.thread_id
    if (sent?.deliveries?.length) {
      for (const delivery of sent.deliveries) topics.add(reply(delivery.thread, delivery.turn))
    } else if (channel && to) topics.add(reply(channel, to))
    // Unaddressed messages belong only to waits on the conversation itself.
    if (!bill && !ran.fire?.facts.turn_id) {
      if (thread) topics.add(reply(thread))
      else if (row) topics.add(topic('answer', row))
    }
  }
  return topics
}
function subscribe(run: Run, box: World, ran: Ran) {
  if (ran.state !== 'waiting' && ran.state !== 'running') return
  const wait = ran.wait, event = wait?.event, on = ran.cursor?.at(-1)?.on ?? ran.on
  const caseId = ran.fire?.facts.bill_id ? topic('bill', ran.fire.facts.bill_id) : on ? topic(on.of, on.id) : ran.id
  const subsequent = ran.did.some(d => d.do === 'wait' && d.outcome)
  for (const key of subjects(box, ran)) {
    const addressed = ran.fire?.facts.turn_id && key === reply(ran.fire.facts.thread_id ?? '', ran.fire.facts.turn_id)
    const since = subsequent ? wait?.since ?? ran.at : addressed ? 0 : ran.at
    run('INSERT OR IGNORE INTO case_wait VALUES(?,?,?,?,?,?,?,?)',
      caseId, ran.id, event?.is === 'job' ? event.id : '', wait?.step ?? '', ran.generation ?? 0, key, since, wait?.until ?? 0)
  }
}
function inbox(run: Run, box: World, turn: Turn) {
  if (turn.way !== 'in' || turn.auto) return []
  const row = box.one('thread', turn.thread)?.row
  const keys = [reply(turn.thread, turn.to)]
  if (!turn.to && row) keys.push(topic('answer', row))
  return keys.filter(key => [...run('INSERT OR IGNORE INTO case_event VALUES(?,?,?) RETURNING eventId', turn.id, key, turn.at)].length)
}
const read = (run: Run, where: string, ...args: (string | number)[]): Wake[] => {
  const rows = run(`SELECT runId,jobId,stepPath,generation,
    max(EXISTS(SELECT 1 FROM case_event e WHERE e.topic=w.topic AND e.occurred>=w.since)) AS answered
    FROM case_wait w WHERE ${where} GROUP BY runId,jobId,stepPath,generation`, ...args)
  return [...rows].map(wake)
}
const wake = (r: Record<string, unknown>): Wake => ({ runId: String(r.runId), jobId: String(r.jobId), stepPath: String(r.stepPath), generation: Number(r.generation), answered: !!r.answered })

// A sheet can create its table and many rows together. Only a run or incoming
// turn can change the subscription index, so keep mixed event batches sequential.
function rowsTogether(run: Run, changes: Change[]): Hit[] {
  if (![...run('SELECT 1 FROM case_wait LIMIT 1')].length) return []
  const keys = [...new Set(changes.filter(one => one.of === 'row').map(one => topic('row', one.item)))]
  const groups = new Map<string, Wake[]>()
  // Stay below the 100 parameter limit on the hosted store.
  for (let i = 0; i < keys.length; i += 80) {
    const part = keys.slice(i, i + 80)
    const rows = run(`SELECT w.topic,runId,jobId,stepPath,generation,
      max(EXISTS(SELECT 1 FROM case_event e WHERE e.topic=w.topic AND e.occurred>=w.since)) AS answered
      FROM case_wait w WHERE w.topic IN (${part.map(() => '?').join(',')})
      GROUP BY w.topic,runId,jobId,stepPath,generation`, ...part)
    for (const row of rows) {
      const key = String(row.topic), targets = groups.get(key) ?? []
      targets.push(wake(row))
      groups.set(key, targets)
    }
  }
  // Keep change order and multiplicity even when one row was edited twice.
  const hits: Hit[] = []
  for (const change of changes) if (change.of === 'row') {
    const targets = groups.get(topic('row', change.item))
    if (targets) hits.push({ targets, change })
  }
  return hits
}
export const dueCases = (run: Run, now: number) => read(run, 'until<=?', now)
export function restoreCases(run: Run, box: World) {
  // Upgrade existing active runs once. Subsequent starts read only open subscriptions.
  if (![...run("SELECT 1 FROM about WHERE key='case-index'")].length) {
    for (const one of box.all('turn')) inbox(run, box, one)
    for (const one of box.all('ran')) subscribe(run, box, one)
    run("INSERT INTO about VALUES('case-index','1')")
  }
  return read(run, '1')
}
export function recordCases(run: Run, box: World, changes: Change[]): Hit[] {
  if (changes.length > 1 && changes.every(one => one.of === 'row' || one.of === 'table')) return rowsTogether(run, changes)
  const hits: Hit[] = []
  for (const change of changes) {
    const { of, item, now, was } = change
    if (of === 'ran') {
      run('DELETE FROM case_wait WHERE runId=?', item)
      if (now) subscribe(run, box, now as Ran)
      const targets = read(run, 'runId=?', item).filter(one => one.answered || one.jobId)
      if (targets.length) hits.push({ targets })
      continue
    }
    if (!['turn', 'job', 'bill', 'row', 'order', 'thread', 'rule'].includes(of)) continue
    const keys = of === 'turn' ? (!was && now ? inbox(run, box, now as Turn) : []) : [topic(of, item)]
    if (of === 'bill' && (now as Bill | null)?.order) keys.push(topic('order', (now as Bill).order!))
    if (of === 'thread') {
      const thread = box.one('thread', item)
      if (thread?.stop && thread.row) keys.push(topic('stop', thread.row))
    }
    for (const key of keys) {
      const targets = read(run, 'topic=?', key).filter(one => of !== 'turn' || one.answered)
      if (targets.length) hits.push({ targets, change })
    }
  }
  return hits
}
