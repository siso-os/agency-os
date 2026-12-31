// origin: siso build. My game: the one to go for now, today's three as sheets of paper with a lamp behind them, the week, my rhythm and my level.
import { useState, type CSSProperties } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/bos/ui'
import { PaperSheet } from '@siso-blocks/bos/papercut'
import { useHouse } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { Pop } from '../base/pop.tsx'
import { go, to, words } from '../base/words.ts'
import { standingOf } from '../wins/work.ts'
import { swap } from './acts.ts'
import { cutOf } from './cut.ts'
import { Stamps } from './marks.tsx'
import { OneQuest } from './one.tsx'
import { isDone, leads, leftOf, othersOf, swapId, toSpend, worthOf, type Stand } from './quests.ts'
import { useMine } from './use-game.ts'
import { counted, far, fill, goFor, pointsSaid, until, useSay } from './words.ts'

const useT = words(
  { next: 'Next up', count: '{n} of {all}', all: 'That was today', allLine: 'All of today is done. The rest of the week can wait.', wait: 'Nothing left for you to do', waitLine: 'What you showed is waiting to be looked at.', show: 'Show it', today: 'Today', week: 'This week', month: 'This month', once: 'Just once', more: 'This month, and once', level: 'Level {n}', left: '{n} points to level {next}', spend: '{n} points to spend', near: '{n} more for “{name}”', enough: 'Enough for “{name}”', swap: 'Change it for another', swapLine: 'Once a day. Nobody sees it.', swapped: 'Changed for today',
    none: 'No quests yet', noneLine: 'A quest is one small thing worth doing, and it counts itself.', nonePlain: 'Whoever leads your team can make the first one.', make: 'Make the first ones', out: 'You are not counted here', outLine: 'No quests, no points, no place in the table. That is fine.', in: 'Count me in', unknown: 'Some of it cannot be counted right now. It is not lost.' },
  { next: 'Tiếp theo', count: '{n} trên {all}', all: 'Hôm nay vậy là xong', allLine: 'Xong hết việc hôm nay. Phần còn lại của tuần cứ từ từ.', wait: 'Bạn không còn gì phải làm', waitLine: 'Kết quả bạn gửi đang chờ xem.', show: 'Gửi kết quả', today: 'Hôm nay', week: 'Tuần này', month: 'Tháng này', once: 'Làm một lần', more: 'Tháng này, và làm một lần', level: 'Cấp {n}', left: 'còn {n} điểm lên cấp {next}', spend: '{n} điểm để đổi quà', near: 'Thêm {n} điểm là đổi được “{name}”', enough: 'Đủ đổi “{name}”', swap: 'Đổi sang việc khác', swapLine: 'Mỗi ngày một lần. Không ai thấy.', swapped: 'Đã đổi hôm nay',
    none: 'Chưa có nhiệm vụ', noneLine: 'Nhiệm vụ là một việc nhỏ đáng làm, và tự đếm.', nonePlain: 'Trưởng nhóm của bạn có thể tạo nhiệm vụ đầu tiên.', make: 'Tạo nhiệm vụ đầu tiên', out: 'Bạn không được tính ở đây', outLine: 'Không nhiệm vụ, không điểm, không có tên trong bảng. Vậy cũng được.', in: 'Tính cả tôi', unknown: 'Có phần hiện chưa đếm được. Không mất đi đâu.' },
)
export function Mine() {
  const t = useT(), say = useSay(), { box, me, today, mine, rhythm } = useMine(), house = useHouse(), [open, setOpen] = useState<string>()
  if (me.plain) return <Nothing under scene="evening-close" title={t.out} line={t.outLine}><Button onClick={() => { box.patch('person', me.id, { plain: undefined }) }}>{t.in}</Button></Nothing>
  const rest = [...mine.once, ...mine.month], all = [...mine.day, ...mine.week, ...rest]; if (!all.length) return <Nothing under scene="road-map" title={t.none} line={leads(box, me) ? t.noneLine : t.nonePlain}>{leads(box, me) ? <Button onClick={() => { go('quests', 'all') }}>{t.make}</Button> : null}</Nothing>
  const { next } = mine, link = next ? goFor(say, house, next.quest) : undefined, waits = all.some((one) => one.is === 'looked')
  const swaps = !box.one('questswap', swapId(today, me.id)), others = swaps ? othersOf(box, me.id, today) : []
  return <div className="ws-quest-mine">
    <section className="ws-quest-top">
      <div>{next && !mine.whole ? <><p>{t.next}</p><h2>{next.quest.name}</h2><span>{[far(say, next), until(say, next, today), `+${worthOf(next.quest).points}`].filter(Boolean).join(' · ')}</span>
        {next.quest.counts.by === 'eye' ? <Button size="lg" onClick={() => setOpen(next.quest.id)}>{t.show}</Button> : link ? <Button size="lg" render={<a href={link.href} />} nativeButton={false}>{link.label}</Button> : null}</> : <><h2>{mine.whole || !waits ? t.all : t.wait}</h2><span>{mine.whole || !waits ? t.allLine : t.waitLine}</span></>}</div>
    </section>
    <div className="ws-quest-today"><List title={t.today} all={mine.day} onOpen={setOpen} others={others} onSwap={(out, into) => swap(box, out, into)} /></div>
    <aside className="ws-quest-side"><Stamps rhythm={rhythm} /></aside>
    <div className="ws-quest-lists">
      <List small title={t.week} all={mine.week} onOpen={setOpen} />
      <List small title={mine.once.length ? mine.month.length ? t.more : t.once : t.month} all={rest} onOpen={setOpen} />
      {all.some((one) => one.is === 'unknown') ? <p className="ws-quest-quiet">{t.unknown}</p> : null}
      <LevelLine />
    </div>
    <OneQuest stand={all.find((one) => one.quest.id === open)} onClose={() => setOpen(undefined)} />
  </div>
}
function LevelLine() {
  const t = useT(), { box, me } = useMine(), { level } = standingOf(box, me.id), game = box.one('house', 'house')?.game, have = toSpend(box, me.id)
  const shelf = game?.shop ? (game.shelf ?? []).filter((one) => !one.off && leftOf(box, one) !== 0).sort((a, z) => a.points - z.points) : [], goal = shelf.find((one) => one.points > have) ?? shelf.at(-1)
  return <section className="ws-quest-level"><div><h2>{fill(t.level, { n: level.level })}</h2><p>{fill(t.left, { n: formatNumber(level.left), next: level.level + 1 })}</p></div><i style={{ '--share': level.share } as CSSProperties} />
    {goal ? <a href={to('quests', 'shop')}><b>{fill(t.spend, { n: formatNumber(Math.max(0, have)) })}</b><span>{goal.points > have ? fill(t.near, { n: goal.points - Math.max(0, have), name: goal.name }) : fill(t.enough, { name: goal.name })}</span></a> : null}</section>
}
function List({ title, all, small, onOpen, others = [], onSwap }: { title: string; all: Stand[]; small?: boolean; onOpen: (id: string) => void; others?: Stand['quest'][]; onSwap?: (out: string, into: string) => void }) {
  const t = useT(), say = useSay(), { today } = useMine(); if (!all.length) return null
  return <section data-small={small || undefined}><h2>{title}{small ? null : <small>{fill(t.count, { n: all.filter((one) => isDone(one.done)).length, all: all.length })}</small>}</h2><ul className="qs-row" data-small={small || undefined}>{all.map((one) => <li key={one.quest.id}>
    <button type="button" className="qs-press" onClick={() => onOpen(one.quest.id)}><PaperSheet cut={cutOf(one.quest)} need={one.quest.need} have={one.have ?? 0} is={one.is} small={small}><b>{one.quest.name}</b><small><span>{[far(say, one), one.is === 'open' && one.quest.per === 'once' ? until(say, one, today) : ''].filter(Boolean).join(' · ')}</span><span>+{one.done?.points ?? worthOf(one.quest).points}</span></small></PaperSheet></button>
    {others.length && onSwap && !one.done ? <Pop label={t.swap} align="end" className="ws-quest-swap" trigger={<button type="button" className="ws-tool" aria-label={`${t.swap}: ${one.quest.name}`} title={t.swap}><ArrowLeftRight aria-hidden="true" /></button>}>{(close) => <><p><b>{t.swap}</b><small>{t.swapLine}</small></p>{others.map((each) => <button key={each.id} type="button" onClick={() => { onSwap(one.quest.id, each.id); close() }}><span><b>{each.name}</b><small>{counted(say, each)}</small></span><em>+{worthOf(each).points}</em></button>)}</>}</Pop> : null}
  </li>)}</ul></section>
}
