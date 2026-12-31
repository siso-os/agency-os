// origin: siso build. The game at work: my quests, the table of the week, and for whoever leads what waits, all quests and the shelf.
import { SlidersHorizontal } from 'lucide-react'
import { QuantityStepper, SegmentedControl, Switch } from '@siso-blocks/bos/ui'
import { useMe } from '../base/box.ts'
import { Head } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { teamsOf } from '../base/teams.ts'
import { setGame } from './acts.ts'
import { Look, waitsFor } from './look.tsx'
import { Make, Sets } from './make.tsx'
import { Mine } from './mine.tsx'
import { alike, leads } from './quests.ts'
import { Ranks } from './ranks.tsx'
import { Rewards } from './rewards.tsx'
import { byOf } from './table.ts'
import { useStrip } from '../base/use-strip.ts'
import { useGame } from './use-game.ts'
import './quests.css'

const useT = words(
  { quests: 'Quests', me: 'Mine', table: 'The table', look: 'To look at', all: 'All quests', shop: 'Rewards', how: 'How it is played', by: 'What the table ranks by', points: 'Points', done: 'Quests', tasks: 'Tasks', answers: 'Answers', blur: 'Keep names back', blurLine: 'People see their own name and how the teams stand. Whoever leads still sees everybody.', store: 'Small rewards for points', storeLine: 'You say what is on the shelf. Whoever leads says yes.', own: 'A rhythm for everybody', ownLine: 'Without it each person has a target of their own, learned from their weeks.', days: 'Days a week', sales: 'Show what {team} sold, to that team and whoever leads it', money: 'What a team sold', salesLine: 'Off, the table says nothing of money.', out: 'Count nothing for me', outLine: 'No quests, no points, no place in the table. Nobody is told.' },
  { quests: 'Nhiệm vụ', me: 'Của tôi', table: 'Bảng tuần', look: 'Chờ xem', all: 'Tất cả', shop: 'Quà', how: 'Cách chơi', by: 'Bảng xếp theo', points: 'Điểm', done: 'Nhiệm vụ', tasks: 'Việc', answers: 'Trả lời', blur: 'Ẩn tên', blurLine: 'Mỗi người thấy tên mình và thứ hạng các nhóm. Trưởng nhóm vẫn thấy mọi người.', store: 'Đổi điểm lấy quà nhỏ', storeLine: 'Bạn chọn quà trên kệ. Trưởng nhóm duyệt.', own: 'Nhịp chung cho mọi người', ownLine: 'Nếu tắt, mỗi người có mục tiêu riêng theo những tuần của họ.', days: 'Số ngày mỗi tuần', sales: 'Cho nhóm {team} và người dẫn dắt thấy nhóm bán được bao nhiêu', money: 'Doanh số của nhóm', salesLine: 'Khi tắt, bảng không nói gì về tiền.', out: 'Không tính gì cho tôi', outLine: 'Không nhiệm vụ, không điểm, không có tên trong bảng. Không ai được báo.' },
)
export default function Quests({ path: [at] }: { path: string[] }) {
  const t = useT(), { box } = useGame(), me = useMe(), lead = leads(box, me), shop = !!box.one('house', 'house')?.game?.shop, waits = lead ? waitsFor(box, me.id).length : 0
  const tabs = [['me', undefined, t.me], ['table', 'table', t.table], ...(lead ? [['look', 'look', t.look], ['all', 'all', t.all]] : []), ...(shop ? [['shop', 'shop', t.shop]] : [])] as [string, string | undefined, string][], now = tabs.some(([, where]) => where === at) && at ? at : 'me'
  // Five words in a row are wider than a phone: the one you are on comes into sight.
  const row = useStrip<HTMLElement>(now)
  return <div className="ws-quests" data-at={now}>
    <Head title={t.quests}><nav className="ws-two" ref={row} aria-label={t.quests}>{tabs.map(([id, where, label]) => <a key={id} href={to('quests', where)} aria-current={id === now ? 'page' : undefined}>{label}{id === 'look' && waits ? <b>{waits}</b> : null}</a>)}</nav>{now === 'all' ? <Sets /> : null}<Rules /></Head>
    {now === 'table' ? <Ranks /> : now === 'look' ? <Look /> : now === 'all' ? <Make /> : now === 'shop' ? <Rewards /> : <Mine />}
  </div>
}
function Rules() {
  const t = useT(), { box } = useGame(), me = useMe(), game = box.one('house', 'house')?.game ?? {}, sales = game.sales ?? []
  return <Pop label={t.how} align="end" className="ws-quest-rules" trigger={<button type="button" className="ws-tool" aria-label={t.how} title={t.how}><SlidersHorizontal aria-hidden="true" /></button>}>
    {isOwner(me) ? <>
      <div><b>{t.by}</b><SegmentedControl label={t.by} value={byOf(box.one('house', 'house'))} onValueChange={(by) => { setGame(box, { by: by as 'points' }) }} options={[{ value: 'points', label: t.points }, { value: 'quests', label: t.done }, { value: 'tasks', label: t.tasks }, { value: 'answers', label: t.answers }]} /></div>
      <div><Switch label={t.blur} checked={!!game.blur} onCheckedChange={(blur: boolean) => { setGame(box, { blur }) }} /><small>{t.blurLine}</small></div>
      <div><Switch label={t.store} checked={!!game.shop} onCheckedChange={(shop: boolean) => { setGame(box, { shop }) }} /><small>{t.storeLine}</small></div>
      <div><Switch label={t.own} checked={!!game.days} onCheckedChange={(on: boolean) => { setGame(box, { days: on ? 3 : undefined }) }} /><small>{t.ownLine}</small>{game.days ? <QuantityStepper label={t.days} value={game.days} min={1} max={7} onValueChange={(days) => { setGame(box, { days: Math.min(7, Math.max(1, Math.round(days || 1))) }) }} /> : null}</div>
      <details><summary>{t.money}</summary><small>{t.salesLine}</small>{teamsOf(box).map((one) => <Switch key={one.id} label={t.sales.replace('{team}', one.name)} checked={sales.some((each) => alike(each, one.name))} onCheckedChange={(on: boolean) => { setGame(box, { sales: on ? [...sales, one.name] : sales.filter((each) => !alike(each, one.name)) }) }} />)}</details>
    </> : null}
    <div><Switch label={t.out} checked={!!me.plain} onCheckedChange={(plain: boolean) => { box.patch('person', me.id, { plain: plain || undefined }) }} /><small>{t.outLine}</small></div>
  </Pop>
}
