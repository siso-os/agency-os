// origin: siso build. A talk read without a model, where no server is behind the page: what somebody took on ("I will write to them today"),
// what was asked of somebody by name, and the day that was said. With a server an agent of yours does this, and reads far more.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { newId, type Deed, type Job, type Message, type Person } from '../base/model.ts'
import { line } from '../agents/jobs.ts'
import { trial } from '../hands/trial.ts'
import { readLine, type Read } from '../mine/read.ts'
import { jot, nowIn } from '../mine/work.ts'

const TAKES = /^(?:(?:and|then|so|ok|okay|yes|sure|good)[,.]?\s+)*(?:i['’]?ll|i will|i can|i['’]?m going to|let me|(?:để )?(?:tôi|mình|em|anh|chị)(?: sẽ)?)\s+(.+)/i, ASKS = /(?:can|could|will|would) you (?:please )?(.+)/i
const upper = (words: string) => words.replace(/^./u, (one) => one.toLocaleUpperCase())
export interface Took { by: Message; read: Read }
/** Everything somebody said they would do, or was asked to. A line that only tells something is none of it. */
export function tookIn(box: Box, talk: Message[]): Took[] {
  const people = box.all('person'), out: Took[] = []
  for (const by of talk) for (const sentence of by.words.split(/(?<=[.!?])\s+|\n+/)) {
    const named = [...sentence.matchAll(/@\[person:([^\]]+)\]/g)].map((one) => one[1]!).filter((id) => people.some((one) => one.id === id)), plain = sentence.replace(/@\[\w+:[^\]]+\]\s*/g, '').trim()
    const mine = TAKES.exec(plain)?.[1], asked = named.length ? (ASKS.exec(plain)?.[1] ?? (/[?]$/.test(plain) ? undefined : plain)) : undefined, said = (mine ?? asked)?.replace(/,? so that .*$/i, '').replace(/[.!?]+$/, '')
    if (!said || said.length < 4) continue
    const read = readLine(said, nowIn(box, by.at)); if (read.title) out.push({ by, read: { ...read, title: upper(read.title), who: mine ? [by.by] : named } })
  }
  return out
}
/** What is still open: the last question nobody answered. */
const open = (talk: Message[]) => { const last = talk.at(-1); return last && /\?\s*$/.test(last.words) ? last.words.split(/(?<=[.!])\s+/).at(-1)! : '' }

export function readTalks(box: Box): () => void {
  const busy = new Set<string>(), timers = new Set<ReturnType<typeof setTimeout>>(), after = (ms: number, run: () => void) => { const timer = setTimeout(() => { timers.delete(timer); run() }, ms); timers.add(timer) }
  const vi = () => box.one('house', 'house')?.lang === 'vi', steps = (at: number): Job['steps'] => (vi() ? ['Đọc từng tin', 'Tìm những gì đã quyết', 'Ghi thành danh sách'] : ['Reading every message', 'Finding what was decided', 'Putting it in a list']).map((words, n) => ({ id: `${n}`, words, state: n < at ? 'done' : n === at ? 'now' : 'todo' }))
  const set = (id: string, part: Partial<Job>, by: string) => { const was = box.one('job', id); if (was && was.state !== 'stopped') box.hear([{ id: newId(), of: 'job', item: id, was, now: { ...was, ...part, at: Date.now() }, by, at: Date.now() }]) }
  function finish(job: Job, agent: Person) {
    const talk = box.all('message').filter((one) => one.id === job.on!.at || one.under === job.on!.at).sort((a, z) => a.at - z.at), found = tookIn(box, talk), left = open(talk)
    const deeds = found.map(({ by, read }, n): Deed => { const { on, step } = trial(box, agent.id); on.together(() => { jot(on, read) }); return { id: newId(), by: agent.id, at: Date.now() + n, tool: 'put_rows', state: 'asks', changes: step(), told: read.title, why: `${called(box.one('person', by.by))}: “${by.words.replace(/@\[\w+:[^\]]+\]\s*/g, '')}”`, job: job.id } }).filter((one) => one.changes.length)
    box.hear(deeds.map((one) => ({ id: newId(), of: 'deed' as const, item: one.id, was: null, now: one, by: agent.id, at: one.at })))
    set(job.id, { state: 'done', steps: steps(3), lines: [...job.lines, line(agent.id, deeds.length ? (vi() ? 'Đây là những gì mọi người đã nhận.' : 'This is what people took on.') : vi() ? `Chưa ai nhận việc gì.${left ? ` Còn hỏi: “${left}”` : ''}` : `Nobody has taken anything on yet.${left ? ` Still open: “${left}”` : ''}`)] }, agent.id)
  }
  const look = () => {
    for (const job of box.all('job')) {
      const agent = box.one('person', job.agent)
      if (job.state !== 'waiting' || !job.on?.at || busy.has(job.id) || !agent) continue
      busy.add(job.id)
      after(500, () => set(job.id, { state: 'running', steps: steps(0) }, agent.id)); after(1_500, () => set(job.id, { steps: steps(1) }, agent.id)); after(2_600, () => set(job.id, { steps: steps(2) }, agent.id)); after(3_400, () => { finish(job, agent); busy.delete(job.id) })
    }
  }
  look()
  const stop = box.subscribe(look)
  return () => { stop(); for (const timer of timers) clearTimeout(timer) }
}
