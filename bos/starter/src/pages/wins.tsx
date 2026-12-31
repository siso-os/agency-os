// origin: siso build. What this person has got done, drawn so it is worth coming back to: a level, a rhythm, quests, badges, the month's race.
import { Heart } from 'lucide-react'
import { Button } from '@siso-blocks/ui'
import { BadgeWall, GoalRace, KudosList, LevelCard, QuestList, RankBoard, RhythmCard, board, race } from '@siso-blocks/bos'
import { dayAt, monthSoFar } from '../business.ts'
import { useDesk } from '../desk.tsx'
import { Head, Panel, Two } from './bits.tsx'

export function Wins() {
  const desk = useDesk(), { b, t, game, me } = desk, today = new Date().toISOString().slice(0, 10), from = `${today.slice(0, 8)}01`
  const end = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).toISOString().slice(0, 10), { have } = monthSoFar(b), whole = b.people.length
  const rows = board(game.lines, b.people.map((one) => one.id), from, today), thanks = b.lang === 'vi' ? ['Cảm ơn đã đỡ ca tối qua.', 'Khách khen bạn rất nhiều.', 'Bàn giao gọn gàng, cảm ơn.'] : ['Thank you for covering last night.', 'The customer could not stop praising you.', 'That handover was spotless.']
  return (
    <>
      <Head title={t.wins}><Button variant="outline" onClick={() => desk.say(t.thanks)}><Heart aria-hidden="true" />{t.thanks}</Button></Head>
      <Two side={<>
        <Panel title={t.board2}><RankBoard rows={rows} me={me.id} names="all" people={b.people.map((one) => ({ id: one.id, name: one.name, role: one.role, src: desk.photo(one.id) }))} /></Panel>
        <Panel><KudosList today={today} items={thanks.map((text, i) => ({ id: `${i}`, from: b.people[(i + 1) % whole]!.name, fromSrc: desk.photo(b.people[(i + 1) % whole]!.id), to: b.people[(i + 3) % whole]!.name, toSrc: desk.photo(b.people[(i + 3) % whole]!.id), text, day: dayAt(-i) }))} /></Panel>
      </>}>
        <div className="st-pair"><Panel><LevelCard state={game.mine.level} today={game.mine.today} week={game.mine.week} /></Panel><Panel><RhythmCard rhythm={game.mine.rhythm} /></Panel></div>
        <Panel><GoalRace title={b.goal.title} have={have} goal={b.goal.need} money race={race(have, b.goal.need, from, end, today, [1, 2, 3, 4, 5, 6])} by={b.people.slice(0, 4).map((one, i) => ({ id: one.id, name: one.name, src: desk.photo(one.id), share: [.4, .28, .2, .12][i]! }))} /></Panel>
        <Panel><QuestList quests={game.mine.quests} /></Panel>
        <Panel><BadgeWall badges={game.mine.badges} today={today} /></Panel>
      </Two>
    </>
  )
}
