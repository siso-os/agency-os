// origin: siso build. The wins module: a wall of what went well, the road everybody walks, your own badges and weeks, the week's board.
import { useState } from 'react'
import { Heart, SlidersHorizontal } from 'lucide-react'
import { Button, Switch } from '@siso-blocks/bos/ui'
import { RankBoard } from '@siso-blocks/bos'
import { Living } from '@siso-blocks/bos/cards'
import { Scenery } from '../base/art.tsx'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, useOne, usePeople } from '../base/box.ts'
import { useHas } from '../modules.tsx'
import { Ground, Head } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { Do } from '../base/do.tsx'
import { go, to, when, words } from '../base/words.ts'
import { standingOf as goalStands } from '../numbers/goals.ts'
import { isOwner } from '../base/line.ts'
import { firstName } from '../people/who.tsx'
import { pictureAtSize } from '../sample/common/pictures.ts'
import { Give } from './give.tsx'
import { Road } from './road.tsx'
import { treeOf } from './tree.tsx'
import { ThanksCard } from './thanks.tsx'
import { useToCard } from './use-card.ts'
import { goodIn, type Good } from './wall.ts'
import { planOf, plays, weekBoard } from './work.ts'
import { Yours } from './yours.tsx'
import './wins.css'

const useT = words(
  {
    intro: 'Thank teammates with a cut-paper card when they help, watch their anniversary trees grow and celebrate team goals reached.',
    growth: 'Each tree grows automatically from an acorn at 2 weeks to a village in its branches at 5 years. Work anniversaries appear on the wall.',
    steps: 'Pick a teammate → choose a card → post it on the wall.', chat: 'Pick a teammate → choose a card → post to the wall. Team chat is included by default.',
    wins: 'Wins', wall: 'The wall', road: 'The road', yours: 'Yours', board: 'This week', give: 'Say thanks', ask: 'Who made your week?', else: 'Somebody else', here: 'here', new: 'New here', hello: 'Say hello', reached: 'Reached', more: 'Show older', how: 'How it is played', all: 'A board for each week', allLine: 'Everybody sees who did most, from finished work.', me: 'Count nothing for me', meLine: 'No points, no badges, no place on the board. Thanks still reach you.', off: 'There is no board here.', on: 'Turn it on', none: 'Nothing is finished yet this week.', counts: 'What counts' },
  {
    intro: 'Gửi thiệp cắt giấy cảm ơn đồng nghiệp khi họ giúp bạn, ngắm cây lớn dần theo thâm niên và mừng cả nhóm đạt mục tiêu.',
    growth: 'Cây tự lớn từ hạt sồi sau 2 tuần thành cả ngôi làng trên cành sau 5 năm. Ngày kỷ niệm vào làm sẽ hiện trên tường.',
    steps: 'Chọn đồng nghiệp → chọn thiệp → đăng lên tường.', chat: 'Chọn đồng nghiệp → chọn thiệp → đăng lên tường. Mặc định thiệp cũng được gửi vào nhóm chat.',
    wins: 'Thành tích', wall: 'Bức tường', road: 'Con đường', yours: 'Của bạn', board: 'Tuần này', give: 'Nói cảm ơn', ask: 'Ai làm tuần này của bạn vui hơn?', else: 'Người khác', here: 'ở đây', new: 'Người mới', hello: 'Chào một tiếng', reached: 'Đã đạt', more: 'Xem cũ hơn', how: 'Cách chơi', all: 'Bảng xếp hạng mỗi tuần', allLine: 'Ai cũng thấy ai làm được nhiều nhất, tính từ việc đã xong.', me: 'Không tính gì cho tôi', meLine: 'Không điểm, không huy hiệu, không có tên trên bảng. Lời cảm ơn vẫn đến với bạn.', off: 'Ở đây không có bảng xếp hạng.', on: 'Bật lên', none: 'Tuần này chưa xong việc nào.', counts: 'Điểm đến từ đâu' },
)
export default function Wins({ path: [tab, more] }: { path: string[] }) {
  const t = useT(), house = useHouse(), me = useMe(), at = tab === 'road' || tab === 'new' || (tab === 'you' && !me.plain) || (tab === 'board' && house.board) ? tab : 'wall'
  if (at === 'new') return <Give to={more} />
  const tabs = [['wall', undefined, t.wall], ['road', 'road', t.road], ...(me.plain ? [] : [['you', 'you', t.yours]]), ...(house.board ? [['board', 'board', t.board]] : [])] as [string, string | undefined, string][]
  return <div className="ws-wins" data-at={at}>
    <Head title={t.wins}><nav className="ws-two" aria-label={t.wins}>{tabs.map(([id, where, label]) => <a key={id} href={to('wins', where)} aria-current={id === at ? 'page' : undefined}>{label}</a>)}</nav><Rules /><Do icon={<Heart aria-hidden="true" />} label={t.give} onClick={() => { go('wins', 'new') }} /></Head>
    {at === 'wall' || at === 'road' ? <p className="ws-wins-intro">{at === 'road' ? t.growth : t.intro}</p> : null}
    {at === 'road' ? <Road /> : at === 'you' ? <Yours /> : at === 'board' ? <Board /> : <Wall seek={tab === 'at' ? more : undefined} />}
  </div>
}
function Rules() {
  const box = useBox(), t = useT(), house = useHouse(), me = useMe()
  return <Pop label={t.how} align="end" className="ws-wins-rules" trigger={<button type="button" className="ws-tool" aria-label={t.how} title={t.how}><SlidersHorizontal aria-hidden="true" /></button>}>
    {isOwner(me) ? <div><Switch label={t.all} checked={!!house.board} onCheckedChange={(board: boolean) => box.patch('house', 'house', { board })} /><small>{t.allLine}</small></div> : null}
    <div><Switch label={t.me} checked={!!me.plain} onCheckedChange={(plain: boolean) => box.patch('person', me.id, { plain: plain || undefined })} /><small>{t.meLine}</small></div>
  </Pop>
}
const FIRST = 9
function Wall({ seek }: { seek?: string }) {
  const box = useBox(), t = useT(), me = useMe(), room = useOne('room', 'everyone'), people = useAll('person'), [many, setMany] = useState(FIRST); useAll('thanks'); useAll('goal')
  const all = goodIn(box), had = seek ? all.findIndex((one) => one.id === seek) : -1, shown = all.slice(0, Math.max(many, had + 1)), near = people.filter((one) => one.id !== me.id && !one.left && one.access !== 'guest').sort((a, z) => Number(!!a.agent) - Number(!!z.agent) || Number(z.team === me.team) - Number(a.team === me.team)).slice(0, 6)
  useToCard(seek)
  return <div className="ws-hung">
    <section className="ws-hung-ask" data-first={all.length ? undefined : ''}><div><h2>{t.ask}</h2><p>{room ? t.chat : t.steps}</p></div>{all.length ? null : <Scenery name="celebration" width={240} />}<ul>{near.map((one) => <li key={one.id}><a href={to('wins', 'new', one.id)}><Who person={one} size={64} /><span>{firstName(one)}</span></a></li>)}</ul><Button variant="outline" onClick={() => { go('wins', 'new') }}>{t.give}</Button></section>
    {shown.map((one) => <One key={one.id} one={one} fresh={one.id === seek} />)}
    {all.length > shown.length ? <button type="button" className="ws-quiet ws-hung-more" onClick={() => setMany(many + 24)}>{t.more}</button> : null}
  </div>
}
function One({ one, fresh }: { one: Good; fresh?: boolean }) {
  const box = useBox(), t = useT(), has = useHas()
  if (one.is === 'thanks') return <ThanksCard one={one.one} fresh={fresh} />
  if (one.is === 'goal') { const is = goalStands(box, one.goal); const says = <><i className="ws-hung-goal-seen"><Living name="win-goal" /></i><span><b>{one.goal.name}</b><small>{is ? is.unit.whole(one.goal.won!.value) : t.reached}<time>{when(one.at)}</time></small></span></>; return has('numbers') ? <a className="ws-hung-goal" data-fresh={fresh || undefined} href={to('numbers', 'goal', one.goal.id)}>{says}</a> : <div className="ws-hung-goal" data-fresh={fresh || undefined}>{says}</div> }
  const { person } = one
  if (one.is === 'step') return <a className="ws-hung-tree" href={to('people', person.id)}><Living name={treeOf(one.step.after)}><Who person={person} size={56} /><span><b>{firstName(person)}, {one.step.name} {t.here}</b><small>{one.step.gives || when(one.at)}</small></span></Living></a>
  return <a className="ws-hung-who" href={to('wins', 'new', person.id)}>
    {person.photo ? <img src={pictureAtSize(person.photo, 320)} alt="" loading="eager" decoding="async" /> : <Ground cover={person.cover ?? 'drawn:mesh'} deep />}
    <span><b>{person.name}</b><small>{t.new}. {person.role}</small></span>
  </a>
}
function Board() {
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(); useAll('row'); useAll('turn'); useAll('round'); useAll('thanks')
  const { rows, all } = weekBoard(box), some = [...people.values()].filter(plays)
  return <div className="ws-board-week">{all ? <RankBoard large rows={rows} people={some.map((one) => ({ id: one.id, name: one.name, role: one.role, src: one.photo }))} me={me.id} onOpen={(id) => { go('people', id) }} /> : <p>{t.none}</p>}
    <section><h2>{t.counts}</h2><ul>{planOf(box).rules.filter((one) => one.id !== 'quest').map((one) => <li key={one.id}><b>{one.points}</b><span>{one.name}</span></li>)}</ul></section></div>
}
