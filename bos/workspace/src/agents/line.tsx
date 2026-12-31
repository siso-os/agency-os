// origin: siso build. One thing said in a job: words with their lists, and under them what was done, each a line you can read at a glance.
import { Check, X } from 'lucide-react'
import { Face } from '@siso-blocks/bos'
import { useAll } from '../base/box.ts'
import type { JobLine, Person } from '../base/model.ts'
import { clock } from '../base/words.ts'
import { rich } from '../talk/said.tsx'
import { AgentFace } from './face.tsx'

export function Line({ line, by, mine }: { line: JobLine; by?: Person; mine: boolean }) {
  const people = useAll('person'), heaps = line.words.split('\n').filter((one) => one.trim()).reduce<{ list: boolean; lines: string[] }[]>((all, one) => { const list = /^\s*[-•] /.test(one), last = all.at(-1), words = one.replace(/^\s*[-•] /, ''); if (list && last?.list) last.lines.push(words); else all.push({ list, lines: [words] }); return all }, [])
  return (
    <article className="ws-job-line" data-mine={mine || undefined}>
      {mine ? null : by?.agent ? <AgentFace person={by} size={30} /> : <Face name={by?.name ?? '?'} src={by?.photo} size={30} />}
      <div>
        {line.did?.length ? <ul className="ws-did">{line.did.map((one, n) => <li key={n} data-no={one.ok === false || undefined}>{one.ok === false ? <X aria-hidden="true" /> : <Check aria-hidden="true" />}{one.words}</li>)}</ul> : null}
        {heaps.map((heap, n) => (heap.list ? <ul key={n}>{heap.lines.map((one, m) => <li key={m}>{rich(one, people)}</li>)}</ul> : <p key={n}>{rich(heap.lines[0]!, people)}</p>))}
        <time>{clock(line.at)}</time>
      </div>
    </article>
  )
}
