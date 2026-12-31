// origin: siso build. What a talk came to, as one list: each line says what would change, before beside after, and can be left out. One yes
// does the rest; the ticks draw themselves one after another, and one press takes all of it back.
import { useState } from 'react'
import { Check, Undo2, X } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { Bits, Says } from '../agents/deed.tsx'
import { AgentFace } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Deed, Job } from '../base/model.ts'
import { clock, to, words } from '../base/words.ts'
import { deedWaits, mayAnswer } from '../hands/answer.ts'
import { WaitsFor } from '../people/who.tsx'
import { rich } from './said.tsx'
import { foundIn, undoAll, yesTo } from './settle.ts'

const useT = words(
  { found: 'One thing came out of this|{n} things came out of this', reads: 'is reading', nothing: 'Nothing to change yet', all: 'Yes|Yes, all {n}', some: 'Yes, these {n}', none: 'Leave it all', no: 'No', by: 'said yes', back: 'Take it back', moved: 'Some of it had been changed since, and stays as it is.', keep: 'Do this one' },
  { found: 'Có một việc từ đây|Có {n} việc từ đây', reads: 'đang đọc', nothing: 'Chưa có gì cần sửa', all: 'Đồng ý|Đồng ý cả {n}', some: 'Đồng ý {n} việc này', none: 'Bỏ hết', no: 'Không', by: 'đã đồng ý', back: 'Rút lại', moved: 'Có phần đã được sửa từ lúc đó, nên giữ nguyên.', keep: 'Làm việc này' },
)
const say = (both: string, n: number) => { const [one, many] = both.split('|') as [string, string]; return (n === 1 ? one : many).replace('{n}', String(n)) }

/** Whoever is given a task is told of it: that goes without saying. */
const telling = ({ changes }: Deed) => { const some = changes.filter((one) => one.of !== 'notice'); return some.length ? some : changes }

export default function Receipt({ job }: { job: Job }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = usePeople(), agent = people.get(job.agent), deeds = foundIn(useAll('deed'), job.id), [out, setOut] = useState<ReadonlySet<string>>(new Set())
  const busy = ['waiting', 'running'].includes(job.state), asks = deeds.filter((one) => one.state === 'asks'), mine = asks.filter((one) => mayAnswer(box, box.me, one)), take = mine.filter((one) => !out.has(one.id)).length, did = deeds.filter((one) => one.state === 'done'), who = did.find((one) => one.said)?.said, step = job.steps.findIndex((one) => one.state === 'now'), last = job.lines.findLast((one) => one.by === job.agent)
  const tell = (left: number) => { if (left) toast({ title: t.moved }) }, turn = (id: string) => { const next = new Set(out); if (!next.delete(id)) next.add(id); setOut(next) }
  return (
    <section className="ws-receipt" data-busy={busy || undefined} data-settled={(!asks.length && did.length > 0) || undefined} aria-live="polite">
      <header><a href={to('agents', job.id)}><AgentFace person={agent} size={32} state={busy ? 'working' : asks.length ? 'asking' : did.length ? 'done' : 'resting'} /></a><b>{busy ? `${agent?.name} ${t.reads}` : deeds.length ? say(t.found, deeds.length) : t.nothing}</b></header>
      {busy ? <p className="ws-receipt-step">{job.steps[step]?.words ?? '…'}<i aria-hidden="true"><i style={{ transform: `scaleX(${job.steps.length ? (step + 0.5) / job.steps.length : 0.1})` }} /></i></p> : null}
      {!busy && !deeds.length && last ? <p className="ws-receipt-word">{rich(last.words, [...people.values()])}</p> : null}
      {deeds.length ? <ul>{deeds.map((one, n) => { const open = mine.includes(one), on = open ? !out.has(one.id) : one.state === 'done' || one.state === 'asks'; return (
        <li key={one.id} data-state={one.state} data-out={!on || undefined} style={{ '--n': n } as Record<string, number>}>
          {open ? <button type="button" role="checkbox" aria-checked={on} aria-label={t.keep} onClick={() => turn(one.id)}><Check aria-hidden="true" /></button> : <i aria-hidden="true">{one.state === 'done' ? <Check /> : one.state === 'no' || one.state === 'back' ? <X /> : null}</i>}
          <a href={to('agents', one.id)}><span><Says changes={telling(one)} todo={one.state !== 'done'} called={one.called} /></span><Bits changes={telling(one)} />{one.why && one.state === 'asks' ? <small>{one.why}</small> : null}</a>
        </li>) })}</ul> : null}
      {mine.length ? <footer><Button onClick={() => { tell(yesTo(box, deeds, out)); setOut(new Set()) }} disabled={!take}><Check aria-hidden="true" />{take === mine.length ? say(t.all, take) : t.some.replace('{n}', String(take))}</Button><button type="button" className="ws-quiet" onClick={() => yesTo(box, deeds, new Set(mine.map((one) => one.id)))}>{mine.length > 1 ? t.none : t.no}</button></footer>
        : asks.length ? <footer><WaitsFor who={deedWaits(box, asks[0]!)} /></footer>
        : did.length ? <footer><span>{who ? `${called(people.get(who.by))} ${t.by} ${clock(who.at)}` : `${agent?.name} ${clock(did.at(-1)!.at)}`}</span><button type="button" className="ws-quiet" onClick={() => tell(undoAll(box, deeds))}><Undo2 aria-hidden="true" />{t.back}</button></footer> : null}
    </section>
  )
}
