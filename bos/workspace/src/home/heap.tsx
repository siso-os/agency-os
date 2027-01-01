// origin: siso build. A heap of ./heaps.ts as it is drawn: whose it is at the start and all they wait for beside it. What does not fit is one calm line.
import { ChevronDown, CheckCheck } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { Button } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useHouse, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { Folds } from '../base/folds.tsx'
import { MarkOf } from '../base/marked.tsx'
import { words } from '../base/words.ts'
import { useNames, useNeeds } from '../modules.tsx'
import type { Answers } from './answer.ts'
import { sameWords, sinceOf, toldOf, type Heap, type Shown } from './heaps.ts'
import { AskRow } from './row.tsx'
import { long } from './sentence.ts'

const useT = words(
  { busy: 'With your agents', since: 'for {time}', own: 'Yours to do', things: '{n} things', people: '{n} people', more: '{n} more', fewer: 'Show fewer', rest: '{n} more', restWho: 'from {who}', restOwn: '{n} of your own', restMany: '{who} and {n} others', and: 'and', yes2: 'Approve both', yesAll: 'Approve all {n}', all: 'All of it' },
  { busy: 'Trợ lý đang làm', since: 'chờ {time}', own: 'Việc của bạn', things: '{n} việc', people: '{n} người', more: 'thêm {n}', fewer: 'Thu gọn', rest: 'Còn {n} việc', restWho: 'của {who}', restOwn: '{n} việc của bạn', restMany: '{who} và {n} người khác', and: 'và', yes2: 'Duyệt cả hai', yesAll: 'Duyệt cả {n}', all: 'Xem hết' },
)
const put = (words: string, all: Record<string, string | number>) => words.replace(/\{(\w+)\}/g, (_, key: string) => String(all[key]))
/** Whose heap it is: a face and a name, how many, and one yes for all of it where that may be. */
function Whose({ heap, now, onSay, waits: still }: { heap: Heap; now: number; onSay: Answers; waits: (id: string) => boolean }) {
  const t = useT(), people = usePeople(), me = useMe(), names = useNames(), { lang } = useHouse(), { is, who, lines, together } = heap, one = lines[0]!.one, n = lines.length, left = together.filter((each) => still(each.id))
  const name = is === 'own' ? t.own : is === 'of' ? names(heap.of) : is === 'kind' ? sameWords(heap) ?? names(heap.of) : people.get(who[0]!)?.name ?? ''
  const since = sinceOf(heap, now), waits = since ? put(t.since, { time: long(now - since, lang) }) : ''
  return <header>
    <span className="ws-heap-face" data-many={who.length > 1 && is === 'kind' ? Math.min(who.length, 3) : undefined} aria-hidden="true">{is === 'own' ? <Who person={me} size={36} /> : who.length ? who.slice(0, is === 'kind' ? 3 : 1).map((id) => <Who key={id} person={people.get(id)} size={who.length > 1 && is === 'kind' ? 30 : 36} state={people.get(id)?.agent ? 'asking' : undefined} />) : <MarkOf href={one.href} size={24} />}</span>
    <div><h3>{name}</h3>{n > 1 ? <small>{[is === 'kind' && who.length > 1 ? put(t.people, { n: who.length }) : put(t.things, { n }), waits].filter(Boolean).join(' · ')}</small> : null}
      {together.length > 1 ? <Button size="sm" variant="outline" className="ws-heap-all" disabled={left.length < 2} data-spent={left.length < 2 || undefined} onClick={(event) => { if (event.detail < 2) onSay(left, 'yes') }}><CheckCheck aria-hidden="true" />{left.length <= 2 ? t.yes2 : put(t.yesAll, { n: left.length })}</Button> : null}</div>
  </header>
}
export function HeapOf({ shown: { heap, lines, more }, open, now, onSay, onOpen, waits, over }: { shown: Shown; open: boolean; now: number; onSay: Answers; onOpen: () => void; /** Nobody has answered it. */ waits: (id: string) => boolean; over: (id: string) => boolean }) {
  const t = useT()
  return <div className="ws-heap" data-is={heap.is}>
    <Whose heap={heap} now={now} onSay={onSay} waits={waits} />
    <div><Folds ones={lines} of={(line) => line.one.id}>{(line) => <AskRow line={line} face={heap.is === 'kind' || (heap.is === 'of' && !!line.one.by)} now={now} onSay={onSay} over={over(line.one.id)} />}</Folds>
      {more || open ? <button type="button" className="ws-heap-more" aria-expanded={open} onClick={onOpen}>{open ? t.fewer : put(t.more, { n: more })}<ChevronDown aria-hidden="true" /></button> : null}</div>
  </div>
}
/** All the heaps that do not fit, in one line: whose they are and how many, and never a list of their own. */
export function Rest({ rest, onOpen }: { rest: Heap[]; onOpen: () => void }) {
  const t = useT(), { lang } = useHouse(), people = usePeople(), names = useNames(), { n, own, who: ids, places } = toldOf(rest), who = [...ids.map((id) => called(people.get(id), lang) || '?'), ...places.map(names)]
  const from = who.length > 4 ? put(t.restMany, { who: who.slice(0, 3).join(', '), n: who.length - 3 }) : who.length > 1 ? `${who.slice(0, -1).join(', ')} ${t.and} ${who.at(-1)}` : who[0]
  return <button type="button" className="ws-heap-rest" aria-expanded={false} onClick={onOpen}>
    <span className="ws-heap-face" aria-hidden="true" data-many={Math.min(3, ids.length) || undefined}>{ids.slice(0, 3).map((id) => <Who key={id} person={people.get(id)} size={26} />)}</span>
    <span><b>{put(t.rest, { n })}</b> {from ? put(t.restWho, { who: from }) : ''}{from && own ? ', ' : ''}{own ? put(t.restOwn, { n: own }) : ''}</span><i>{t.all}<ChevronDown aria-hidden="true" /></i></button>
}
/** What agents have in hand: nothing to do for anybody, so in one quiet line each. */
export function AtWork() {
  const t = useT(), { agents } = useNeeds(), people = usePeople(), { lang } = useHouse(), now = useNow(60_000)
  return agents.length ? <section className="ws-atwork" aria-labelledby="ws-atwork"><h2 id="ws-atwork">{t.busy}<small>{agents.length}</small></h2><ul>{agents.slice(0, 4).map((one) => <li key={one.id}><a href={one.href}><Who person={people.get(one.agent)} size={28} state="working" /><b>{one.title}</b><time>{long(Math.max(60_000, now - one.at), lang)}</time></a></li>)}</ul></section> : null
}
