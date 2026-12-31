// origin: siso build. One's own page: the trophy cabinet, level shield, streak flame, optional month rank when the house turns the board on, quests, and where each point came from.
import { useState, type CSSProperties } from 'react'
import { formatNumber } from '@siso-blocks/bos/ui'
import { PointsBook, QuestList } from '@siso-blocks/bos'
import { Living } from '@siso-blocks/bos/cards'
import { Level, QuestBar, Rank, Streak } from '../base/art.tsx'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { count, to, words } from '../base/words.ts'
import { markOf, markSays } from './marks.ts'
import { isOn } from '../own/block.ts'
import { Stamps } from '../quests/marks.tsx'
import Shelf from './cabinet.tsx'
import { linesFor, monthBoard, planOf, rhythmOf, standingOf, thankedFor } from './work.ts'

const useT = words(
  { for: 'What people thank you for', none: 'Nobody has thanked you here yet. Say it first.', book: 'Where every point came from', quests: 'Worth finishing', level: 'Level', left: 'points to', week: 'this week', today: 'today', streak: 'week in a row|weeks in a row', run: '{n} of {all} days this week', rest: 'Days off this week', play: 'See your quests', rank: 'This month', rankPlace: 'Place {n}' },
  { for: 'Mọi người cảm ơn bạn vì', none: 'Chưa ai cảm ơn bạn ở đây. Hãy là người nói trước.', book: 'Từng điểm đến từ đâu', quests: 'Đáng làm cho xong', level: 'Cấp', left: 'điểm nữa lên', week: 'tuần này', today: 'hôm nay', streak: 'tuần liền|tuần liền', run: '{n} trên {all} ngày tuần này', rest: 'Tuần này nghỉ', play: 'Xem nhiệm vụ của bạn', rank: 'Tháng này', rankPlace: 'Hạng {n}' },
)
export function Yours() {
  const box = useBox(), t = useT(), house = useHouse(), { lang } = house, me = useMe(), [book, setBook] = useState(false); useAll('row'); useAll('round'); useAll('turn'); useAll('thanks'); useAll('duty'); useAll('leave'); useAll('questdone')
  const is = standingOf(box, me.id), plan = planOf(box), had = thankedFor(box, me.id), rhythm = rhythmOf(box, me.id), played = isOn(house, 'quests')
  const myMonth = house.board ? monthBoard(box).rows.find((row) => row.who === me.id) : undefined
  const questOrder = [...is.quests].sort((a, z) => Number(z.done) - Number(a.done))
  const doneQuests = questOrder.filter((one) => one.done).length
  return <div className="ws-yours-in">
    <div className="ws-yours-hero">
      <div className="ws-yours-level">
        <Level n={Math.min(50, is.level.level)} progress={is.level.share} size={88} label={`${t.level} ${is.level.level}`} />
        <div><strong>{t.level} {is.level.level}</strong><i style={{ '--share': is.level.share } as CSSProperties} /><p><span>{formatNumber(is.level.left)} {t.left} {t.level.toLowerCase()} {is.level.level + 1}</span><span><b>+{formatNumber(is.week)}</b> {t.week}, <b>+{formatNumber(is.today)}</b> {t.today}</span></p></div>
      </div>
      <div className="ws-yours-stats">
        <div className="ws-yours-stat"><Streak days={rhythm.run} showCount={false} size={48} label={count(rhythm.run, t.streak)} /><span><b>{count(rhythm.run, t.streak)}</b><small>{rhythm.now.goal ? t.run.replace('{n}', formatNumber(Math.min(rhythm.now.days.length, rhythm.now.goal))).replace('{all}', formatNumber(rhythm.now.goal)) : t.rest}</small></span></div>
        {myMonth?.rank ? <div className="ws-yours-stat"><Rank place={myMonth.rank} size={48} label={t.rankPlace.replace('{n}', String(myMonth.rank))} /><span><b>{t.rankPlace.replace('{n}', String(myMonth.rank))}</b><small>{t.rank}</small></span></div> : null}
      </div>
    </div>
    <Shelf person={me} whole />
    <div className="ws-yours-top">
      <Stamps rhythm={rhythm} />
      {played ? <section><h2>{t.quests}</h2><p><a href={to('quests')}>{t.play}</a></p></section> : <section><h2>{t.quests}</h2>{questOrder.length ? <div className="ws-yours-questbar"><QuestBar steps={questOrder.map((one, idx) => ({ at: idx + 1, label: one.name, reached: one.done }))} done={doneQuests} compact label={t.quests} /></div> : null}<QuestList quests={is.quests} /></section>}
      <section><h2>{t.for}</h2>{had.length ? <ul className="ws-yours-for">{had.map((one) => { const look = markOf(one.mark); return <li key={one.mark}><Living name={look.card} /><b>{one.many}</b><span>{markSays(one.mark, lang)}</span></li> })}</ul> : <p><a href={to('wins', 'new')}>{t.none}</a></p>}</section>
    </div>
    <details open={book} onToggle={(event) => setBook(event.currentTarget.open)}><summary>{t.book}</summary>{book ? <PointsBook lines={[...linesFor(box, me.id)].reverse()} plan={plan} /> : null}</details>
  </div>
}
