// origin: siso build. The shelf of small rewards: what there is for points, what was asked for, and the book of what was given.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, Drawer, Input, QuantityStepper, Switch, formatNumber } from '@siso-blocks/bos/ui'
import { Lantern, Lanterns } from '@siso-blocks/bos/papercut'
import { Who } from '../agents/face.tsx'
import { useMe, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Glyph } from '../base/glyph.tsx'
import { newId, type ShelfTreat, type Treat } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { when, words } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { askTreat, giveTreat, setGame, takeTreat } from './acts.ts'
import { leftOf, looksAfter, toSpend } from './quests.ts'
import { useGame } from './use-game.ts'
import { fill, pointsSaid, useSay } from './words.ts'

const useT = words(
  { have: 'to spend', line: 'Your level stays when you spend.', ask: 'Ask for it', short: '{n} more', gone: 'None left', left: '{n} left', asks: 'Asked for', give: 'Give it', no: 'Not now', why: 'Why not?', send: 'Say it', back: 'Back', book: 'What was given', waits: 'waits for a yes', given: 'given by {who}', refused: 'not now: {why}', shelf: 'On the shelf', add: 'Add a reward', name: 'What is it?', like: 'Pick the music for a day', worth: 'Points', some: 'Only so many', many: 'How many', keep: 'Put it on the shelf', off: 'Take it off', close: 'Close', change: 'Change', none: 'The shelf is empty', noneLine: 'Something small and kind works best: an early evening, the choice of music, lunch.', drop: 'Take back', yours: 'Yours to use', use: 'Use it', from: '{who} gave it, {at}', used: 'used' },
  { have: 'để đổi quà', line: 'Đổi quà không làm giảm cấp của bạn.', ask: 'Xin đổi', short: 'thêm {n}', gone: 'Đã hết', left: 'còn {n}', asks: 'Đang xin', give: 'Tặng', no: 'Để sau', why: 'Vì sao chưa được?', send: 'Gửi', back: 'Quay lại', book: 'Đã tặng', waits: 'đang chờ duyệt', given: '{who} tặng', refused: 'chưa được: {why}', shelf: 'Trên kệ', add: 'Thêm quà', name: 'Quà gì?', like: 'Chọn nhạc cho cả ngày', worth: 'Điểm', some: 'Có giới hạn', many: 'Bao nhiêu', keep: 'Đặt lên kệ', off: 'Bỏ khỏi kệ', close: 'Đóng', change: 'Sửa', none: 'Kệ đang trống', noneLine: 'Quà nhỏ và ấm áp là hợp nhất: về sớm, chọn nhạc, bữa trưa.', drop: 'Rút lại', yours: 'Quà của bạn', use: 'Dùng', from: '{who} tặng, {at}', used: 'đã dùng' },
)
export function Rewards() {
  const t = useT(), say = useSay(), { box } = useGame(), me = useMe(), people = usePeople(), [open, setOpen] = useState<string>(), have = toSpend(box, me.id), shelf = (box.one('house', 'house')?.game?.shelf ?? []).filter((one) => !one.off), owner = isOwner(me)
  const treats = [...box.all('treat')].sort((a, z) => z.at - a.at), asked = treats.filter((one) => !one.answer && one.who !== me.id && looksAfter(box, me.id, one.who)), mine = treats.filter((one) => one.who === me.id && !one.answer), ready = treats.filter((one) => one.who === me.id && one.answer?.yes && !one.used), book = treats.filter((one) => one.answer && !ready.includes(one) && (one.who === me.id || looksAfter(box, me.id, one.who))).slice(0, 12), one = shelf.find((each) => each.id === open)
  return <div className="ws-quest-shop">
    {me.plain ? null : <p className="ws-quest-lead"><strong>{pointsSaid(say, Math.max(0, have))}</strong><span>{t.have}. {t.line}</span></p>}
    <section className="ws-quest-shelf"><h2>{t.shelf}{owner ? <Do data-square="" data-quiet="" icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => setOpen('new')} /> : null}</h2>
      {shelf.length ? <Lanterns>{shelf.map((each, n) => { const left = leftOf(box, each), waits = mine.find((one) => one.of === each.id); return <Lantern key={each.id} n={n} shade={<Glyph icon={each.icon} or="Gift" size={44} />} lit={left !== 0 && (!!waits || me.plain || have >= each.points)}>{owner ? <button type="button" className="ql-name" onClick={() => setOpen(each.id)} title={t.change}>{each.name}</button> : <b>{each.name}</b>}<small>{[pointsSaid(say, each.points), waits ? t.waits : left === undefined ? '' : left ? fill(t.left, { n: left }) : t.gone].filter(Boolean).join(' · ')}</small>
        {me.plain ? null : waits ? <button type="button" className="ws-quiet" onClick={() => { box.drop('treat', waits.id) }}>{t.drop}</button> : left === 0 ? null : have >= each.points ? <Button variant="outline" onClick={() => { askTreat(box, each) }}>{t.ask}</Button> : <em>{fill(t.short, { n: formatNumber(each.points - Math.max(0, have)) })}</em>}</Lantern> })}</Lanterns>
        : <Nothing under scene="market-stall" title={t.none} line={t.noneLine} />}</section>
    {asked.length ? <section><h2>{t.asks}</h2><ul className="ws-quest-rows">{asked.map((each, n) => <Asked key={each.id} one={each} first={!n} />)}</ul></section> : null}
    {ready.length ? <section><h2>{t.yours}</h2><ul className="ws-quest-rows">{ready.map((each) => <li key={each.id}><span className="ws-quest-row"><Glyph icon={shelf.find((one) => one.id === each.of)?.icon ?? 'Gift'} or="Gift" size={20} tile /><span className="ws-quest-says"><b>{each.name}</b><small>{fill(t.from, { who: people.get(each.answer!.by)?.name ?? '', at: when(each.answer!.at) })}</small></span><Button variant="outline" onClick={() => { takeTreat(box, each) }}>{t.use}</Button></span></li>)}</ul></section> : null}
    {book.length ? <section><h2>{t.book}</h2><ul className="ws-quest-rows" data-low="">{book.map((each) => { const person = people.get(each.who), by = people.get(each.answer!.by)?.name ?? ''; return <li key={each.id}><span className="ws-quest-row">{person ? <Who person={person} size={40} /> : null}<span className="ws-quest-says"><b>{each.name}</b><small>{person?.name}, {each.answer!.yes ? [fill(t.given, { who: by }), each.used ? t.used : ''].filter(Boolean).join(' · ') : fill(t.refused, { why: each.answer!.words ?? '' })}</small></span><time>{when(each.answer!.at)}</time></span></li> })}</ul></section> : null}
    <Drawer open={!!open} onClose={() => setOpen(undefined)} title={one?.name ?? t.add} closeLabel={t.close}>{open ? <Edit key={open} one={one} shelf={box.one('house', 'house')?.game?.shelf ?? []} onKeep={(all) => { setGame(box, { shelf: all }); setOpen(undefined) }} /> : null}</Drawer>
  </div>
}
function Asked({ one, first }: { one: Treat; first: boolean }) {
  const t = useT(), say = useSay(), { box } = useGame(), person = usePeople().get(one.who), [why, setWhy] = useState<string>()
  return <li><span className="ws-quest-row">{person ? <Who person={person} size={40} /> : null}<span className="ws-quest-says"><b>{one.name}</b><small>{person?.name}, {when(one.at)} · {pointsSaid(say, one.points)}</small></span>
    {why === undefined ? <span className="ws-quest-do"><Button variant={first ? 'default' : 'outline'} onClick={() => { giveTreat(box, one, true) }}>{t.give}</Button><Button variant="ghost" onClick={() => setWhy('')}>{t.no}</Button></span> : <form className="ws-quest-do" onSubmit={(event) => { event.preventDefault(); if (why.trim()) giveTreat(box, one, false, why) }}><Input autoFocus aria-label={t.why} placeholder={t.why} value={why} maxLength={100} onChange={(event) => setWhy(event.target.value)} /><Button type="submit" disabled={!why.trim()}>{t.send}</Button><button type="button" className="ws-quiet" onClick={() => setWhy(undefined)}>{t.back}</button></form>}</span></li>
}
function Edit({ one, shelf, onKeep }: { one: ShelfTreat | undefined; shelf: ShelfTreat[]; onKeep: (all: ShelfTreat[]) => void }) {
  const t = useT(), [name, setName] = useState(one?.name ?? ''), [points, setPoints] = useState(one?.points ?? 50), [left, setLeft] = useState(one?.left)
  const keep = () => { const { left: _left, ...rest } = one ?? { id: newId(), icon: 'Gift', name: '', points: 0 }, next: ShelfTreat = { ...rest, name: name.trim(), points, ...(left === undefined ? {} : { left }) }; onKeep(one ? shelf.map((each) => (each.id === one.id ? next : each)) : [...shelf, next]) }
  return <form className="ws-quest-one" onSubmit={(event) => { event.preventDefault(); if (name.trim()) keep() }}>
    <label><span>{t.name}</span><Input autoFocus={!one} value={name} placeholder={t.like} maxLength={80} onChange={(event) => setName(event.target.value)} /></label>
    <QuantityStepper label={t.worth} value={points} min={5} max={5000} step={5} onValueChange={(n) => setPoints(Math.max(5, Math.round(n || 5)))} />
    <div><Switch label={t.some} checked={left !== undefined} onCheckedChange={(on: boolean) => setLeft(on ? 1 : undefined)} /></div>{left === undefined ? null : <QuantityStepper label={t.many} value={left} min={1} max={999} onValueChange={(n) => setLeft(Math.max(1, Math.round(n || 1)))} />}
    <p className="ws-quest-do"><Button type="submit" disabled={!name.trim()}>{t.keep}</Button>{one ? <Button type="button" variant="ghost" onClick={() => onKeep(shelf.map((each) => (each.id === one.id ? { ...each, off: Date.now() } : each)))}>{t.off}</Button> : null}</p>
  </form>
}
