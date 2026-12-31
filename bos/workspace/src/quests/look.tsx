// origin: siso build. For whoever leads: what waits to be looked at, one on top of the other. Yes, or not yet with a word, and the next one is there.
import { ListEnd } from '../base/work-ends.tsx'
import { useState } from 'react'
import { Button, Input } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useMe, usePeople } from '../base/box.ts'
import type { QuestDone } from '../base/model.ts'
import { go, when, words } from '../base/words.ts'
import { firstName } from '../people/who.tsx'
import { look } from './acts.ts'
import { Proof } from './one.tsx'
import { looksAfter } from './quests.ts'
import { useGame } from './use-game.ts'
import { fill } from './words.ts'

const useT = words(
  { yes: 'Yes, that counts', not: 'Not yet', why: 'What is missing?', send: 'Say it', back: 'Back', then: 'Then', none: 'Nothing waits for you', noneLine: 'When somebody shows what they did, it stands here.', all: 'See all quests', leave: 'Later', only: 'the only one', many: '{n} wait for you' },
  { yes: 'Được, tính điểm', not: 'Chưa được', why: 'Còn thiếu gì?', send: 'Gửi', back: 'Quay lại', then: 'Tiếp theo', none: 'Không có gì chờ bạn', noneLine: 'Khi ai đó gửi kết quả, nó sẽ ở đây.', all: 'Xem mọi nhiệm vụ', leave: 'Để sau', only: 'chỉ có một', many: '{n} kết quả đang chờ bạn' },
)
export const waitsFor = (box: ReturnType<typeof useGame>['box'], me: string): QuestDone[] => box.all('questdone').filter((one) => one.state === 'shown' && one.who !== me && looksAfter(box, me, one.who)).sort((a, z) => a.at - z.at)
export function Look() {
  const t = useT(), { box } = useGame(), me = useMe(), [later, setLater] = useState<string[]>([]), all = waitsFor(box, me.id), some = [...all.filter((one) => !later.includes(one.id)), ...later.flatMap((id) => all.filter((one) => one.id === id))], one = some[0]
  if (!one) return <ListEnd place="quests" state={box.all('questdone').some(each => each.seen?.by === me.id) ? 'done' : 'new'} line={t.none} action={<button type="button" onClick={() => go('quests', 'all')}>{t.all}</button>} />
  return <div className="ws-quest-look"><One key={one.id} one={one} many={some.length} onLater={some.length > 1 ? () => setLater([...later.filter((id) => id !== one.id), one.id]) : undefined} />
    {some.length > 1 ? <section><h2>{t.then}</h2><ul>{some.slice(1, 6).map((each) => <Small key={each.id} one={each} onOpen={() => setLater([...some.filter((other) => other !== each).map((other) => other.id)])} />)}</ul></section> : null}</div>
}
function Small({ one, onOpen }: { one: QuestDone; onOpen: () => void }) { const person = usePeople().get(one.who); return <li><button type="button" onClick={onOpen}>{person ? <Who person={person} size={40} /> : null}<span className="ws-quest-says"><b>{person?.name}</b><small>{one.name}</small></span><time>{when(one.at)}</time></button></li> }
function One({ one, many, onLater }: { one: QuestDone; many: number; onLater?: () => void }) {
  const t = useT(), { box } = useGame(), person = usePeople().get(one.who), about = box.one('quest', one.quest)?.about, [says, setSays] = useState<string>()
  return <article>
    <p>{many > 1 ? fill(t.many, { n: many }) : null}</p>
    <header>{person ? <Who person={person} size={56} /> : null}<div><h2>{one.name}</h2><span>{person ? firstName(person) : ''}, {when(one.at)}{about ? ` · ${about}` : ''}</span></div></header>
    <Proof proof={one.proof ?? []} />
    {says === undefined ? <div className="ws-quest-do"><Button size="lg" onClick={() => { look(box, one, true) }}>{t.yes}, +{one.points}</Button><Button size="lg" variant="outline" onClick={() => setSays('')}>{t.not}</Button>{onLater ? <button type="button" className="ws-quiet" onClick={onLater}>{t.leave}</button> : null}</div>
      : <form className="ws-quest-do" onSubmit={(event) => { event.preventDefault(); if (says.trim()) look(box, one, false, says) }}><Input autoFocus aria-label={t.why} placeholder={t.why} value={says} maxLength={120} onChange={(event) => setSays(event.target.value)} /><Button type="submit" disabled={!says.trim()}>{t.send}</Button><button type="button" className="ws-quiet" onClick={() => setSays(undefined)}>{t.back}</button></form>}
  </article>
}
