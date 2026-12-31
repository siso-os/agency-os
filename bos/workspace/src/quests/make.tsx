// origin: siso build. For whoever leads: a quest out of one sentence, the sets to begin with, and all there are, with the ones nobody touches said out loud.
import { useState } from 'react'
import { Layers, Sparkles } from 'lucide-react'
import { Button, Drawer, Input, QuantityStepper, SegmentedControl, useToast } from '@siso-blocks/bos/ui'
import { addDays } from '@siso-blocks/bos'
import { CutMark, PaperSheet } from '@siso-blocks/bos/papercut'
import { giveJob } from '../agents/jobs.ts'
import { useHouse, useMe, usePeople } from '../base/box.ts'
import type { Box } from '../base/box.ts'
import type { Quest, QuestPer } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { count, go, words } from '../base/words.ts'
import { teamsOf } from '../base/teams.ts'
import { makeQuest, makeSet, takeOut } from './acts.ts'
import { cutOf } from './cut.ts'
import { PickCut } from './pick.tsx'
import { doneBy, isDone, isLive, mayMake, roundOf, thoseFor, worthOf } from './quests.ts'
import { doable } from './measures.ts'
import { SETS, setOf, type SetId } from './ready.ts'
import { nameFor, read, takesFor, type Read } from './sentence.ts'
import { useGame } from './use-game.ts'
import { counted, fill, often, useSay, whom } from './words.ts'

const useT = words(
  { ask: 'What should happen, for whom, how often?', example: 'For example:', like: 'Everybody on nights: answer within 5 minutes, ten times, this week', make: 'Make this quest', guess: 'Taken, as nothing was said:', per: 'every week', need: 'once', counts: 'you look at a picture or a link', notYours: 'You can make quests for the people you lead. Say which team.', agent: 'Let {name} turn it into one', agentSaid: '{name} is on it', words: 'Make a quest of this with automate, as “Quest: …”, in one clear sentence that says who, what, how many and how often: ', made: 'It is there from now on', undo: 'Undo', sets: 'Ready sets', setsLine: 'You can change or take out each of them after.', shop: 'A shop', kitchen: 'A kitchen', agency: 'An agency', office: 'An office', quests: 'quest|quests', added: '{n} added', had: 'All of these are there already',
    did: '{n} of {all}', nobody: 'Nobody yet', cold: 'Nobody has touched these for four weeks', live: 'What there is', none: 'No quests yet. Say the first one above, or begin with a ready set.', close: 'Close', name: 'Name', about: 'What to show', many: 'How many', often: 'How often', day: 'Each day', week: 'Each week', month: 'Each month', out: 'Take it out', keep: 'Keep it', outLine: 'What people earned with it stays theirs.', worth: 'Worth', minutes: 'Minutes it takes', what: 'What counts', who: 'For' },
  { ask: 'Việc gì, cho ai, bao lâu một lần?', example: 'Ví dụ:', like: 'Mọi người ca đêm: trả lời trong 5 phút, mười lần, tuần này', make: 'Tạo nhiệm vụ này', guess: 'Tự hiểu, vì chưa nói rõ:', per: 'mỗi tuần', need: 'một lần', counts: 'bạn xem ảnh hoặc đường dẫn', notYours: 'Bạn tạo được nhiệm vụ cho người mình dẫn dắt. Hãy nói nhóm nào.', agent: 'Nhờ {name} viết thành nhiệm vụ', agentSaid: '{name} đang làm', words: 'Hãy tạo nhiệm vụ từ câu này bằng automate, dạng “Nhiệm vụ: …”, một câu rõ ràng nói ai, việc gì, mấy lần, bao lâu một lần: ', made: 'Có hiệu lực từ bây giờ', undo: 'Hoàn tác', sets: 'Bộ có sẵn', setsLine: 'Sau đó bạn có thể sửa hoặc bỏ từng cái.', shop: 'Cửa hàng', kitchen: 'Bếp', agency: 'Công ty nghệ sĩ', office: 'Văn phòng', quests: 'nhiệm vụ|nhiệm vụ', added: 'Đã thêm {n}', had: 'Tất cả đã có sẵn',
    did: '{n} trên {all}', nobody: 'Chưa ai làm', cold: 'Bốn tuần nay chưa ai làm', live: 'Đang có', none: 'Chưa có nhiệm vụ. Hãy viết cái đầu tiên ở trên, hoặc bắt đầu với bộ có sẵn.', close: 'Đóng', name: 'Tên', about: 'Cần gửi gì', many: 'Mấy lần', often: 'Bao lâu một lần', day: 'Mỗi ngày', week: 'Mỗi tuần', month: 'Mỗi tháng', out: 'Bỏ nhiệm vụ này', keep: 'Lưu', outLine: 'Điểm mọi người đã có vẫn là của họ.', worth: 'Được', minutes: 'Số phút cần', what: 'Tính những gì', who: 'Cho' },
)
const COLD = 28
/** It has been there for a week and longer, and in four weeks nobody has done it once. */
const cold = (box: Box, one: Quest, today: string) => { const since = addDays(today, -COLD); return one.from <= addDays(today, -7) && !box.all('questdone').some((each) => each.quest === one.id && each.on > since) }
export function Make() {
  const t = useT(), { box, today } = useGame(), me = useMe(), [open, setOpen] = useState<string>(), all = box.all('quest').filter((one) => isLive(one, today)), still = all.filter((one) => cold(box, one, today)), rest = all.filter((one) => !still.includes(one))
  return <div className="ws-quest-make">
    <Sentence onMade={setOpen} />
    {all.length ? null : <p className="ws-quest-quiet">{t.none}</p>}
    {still.length ? <Rows title={t.cold} all={still} onOpen={setOpen} /> : null}{rest.length ? <Rows title={t.live} all={rest} onOpen={setOpen} /> : null}
    <Drawer open={!!open} onClose={() => setOpen(undefined)} title={box.one('quest', open)?.name ?? ''} closeLabel={t.close}>{open && box.one('quest', open) ? <Change key={open} one={box.one('quest', open)!} fixed={!mayMake(box, me, box.one('quest', open)!.for)} onClose={() => setOpen(undefined)} /> : null}</Drawer>
  </div>
}
function Rows({ title, all, onOpen }: { title: string; all: Quest[]; onOpen: (id: string) => void }) {
  const t = useT(), say = useSay(), { box, today } = useGame(), people = usePeople()
  return <section><h2>{title}</h2><ul className="ws-quest-rows">{all.map((one) => { const those = thoseFor(box, one, today), round = roundOf(one.per, today), did = those.filter((each) => isDone(doneBy(box, one.id, each.id, round))).length; return <li key={one.id}><button type="button" className="ws-quest-row" onClick={() => onOpen(one.id)}>
    <CutMark cut={cutOf(one)} /><span className="ws-quest-says"><b>{one.name}</b><small>{whom(say, one, people, box.all('department'))} · {often(say, one)} · {one.counts.by === 'app' ? say.self : say.shown}</small></span><span className="ws-quest-did" data-none={!did || undefined}>{did ? fill(t.did, { n: did, all: those.length }) : t.nobody}</span><em>+{worthOf(one).points}</em></button></li> })}</ul></section>
}
function Sentence({ onMade }: { onMade: (id: string) => void }) {
  const t = useT(), say = useSay(), { box } = useGame(), me = useMe(), people = usePeople(), { lang } = useHouse(), { toast } = useToast(), [said, setSaid] = useState(''), is = read(said, { teams: teamsOf(box).map((one) => one.name), depts: box.all('department'), people: box.all('person') }, lang), may = !!is && mayMake(box, me, is.for), helper = box.all('person').find((one) => one.agent && !one.left && one.boss === me.id) ?? box.all('person').find((one) => one.agent && !one.left)
  const make = (one: Read) => { const made = makeQuest(box, one); setSaid(''); toast({ type: 'success', title: t.made, action: { label: t.undo, onClick: () => takeOut(box, made) } }); if (one.guessed.length) onMade(made.id) }
  const lost = !!is?.guessed.includes('counts')
  return <form className="ws-quest-ask" onSubmit={(event) => { event.preventDefault(); if (is && may) make(is) }}>
    <label><b>{t.ask}</b><Input value={said} maxLength={240} onChange={(event) => setSaid(event.target.value)} /></label>
    {said ? null : <button type="button" className="ws-quest-like" onClick={() => setSaid(t.like)}>{t.example} <span>{t.like}</span></button>}
    {is ? <div className="ws-quest-draft" aria-live="polite"><strong>{is.name}</strong><span>{whom(say, is, people, box.all('department'))} · {is.once ? say[`only-${is.per as 'week'}`] : say[is.per]} · {counted(say, is)} · +{worthOf(is).points}</span>
      {!may ? <small>{t.notYours}</small> : is.guessed.length ? <small>{t.guess} {is.guessed.map((one) => t[one]).join(', ')}.</small> : null}
      <p><Button type="submit" disabled={!may}>{t.make}</Button>{lost && helper ? <Button type="button" variant="ghost" onClick={() => { const job = giveJob(box, helper.id, t.words + said); setSaid(''); toast({ type: 'success', title: fill(t.agentSaid, { name: helper.name }) }); go('agents', job.id) }}><Sparkles aria-hidden="true" />{fill(t.agent, { name: helper.name })}</Button> : null}</p></div> : null}
  </form>
}
/** For everybody where they may, else for the department or the team they lead. */
export function Sets() {
  const t = useT(), { box } = useGame(), me = useMe(), house = useHouse(), { lang } = house, { toast } = useToast(), dept = box.all('department').find((one) => mayMake(box, me, { dept: one.id }))?.id, team = teamsOf(box).find((one) => mayMake(box, me, { team: one.name }))?.name, to = mayMake(box, me, {}) ? {} : dept ? { dept } : team ? { team } : undefined
  if (!to) return null
  const those = (id: SetId) => setOf(id, lang).filter((one) => doable(house, one)), add = (id: SetId) => { const n = makeSet(box, those(id), to); toast({ type: n ? 'success' : 'info', title: n ? fill(t.added, { n: count(n, t.quests) }) : t.had }) }
  return <Pop label={t.sets} align="end" className="ws-quest-swap" trigger={<button type="button" className="ws-tool" aria-label={t.sets} title={t.sets}><Layers aria-hidden="true" /><span>{t.sets}</span></button>}>{(close) => <><p><b>{t.sets}</b><small>{t.setsLine}</small></p>{SETS.map((id) => { const some = those(id); return <button key={id} type="button" onClick={() => { add(id); close() }}><span><b>{t[id]}</b><small>{some.slice(0, 3).map((one) => one.name).join(', ')}</small></span><em>{some.length}</em></button> })}</>}</Pop>
}
function Change({ one, fixed, onClose }: { one: Quest; fixed: boolean; onClose: () => void }) {
  const t = useT(), say = useSay(), { box } = useGame(), people = usePeople(), { lang } = useHouse(), [name, setName] = useState(one.name), [about, setAbout] = useState(one.about ?? ''), [need, setNeed] = useState(one.need), [minutes, setMinutes] = useState(one.minutes), [per, setPer] = useState<QuestPer>(one.per), [cut, setCut] = useState(cutOf(one)), eye = one.counts.by === 'eye'
  // Its name says the number, unless somebody gave it one of their own.
  const more = (n: number) => { const next = Math.max(1, Math.round(n || 1)); if (name === nameFor(one.counts, need, lang)) setName(nameFor(one.counts, next, lang)); if (minutes === takesFor(one.counts, need)) setMinutes(takesFor(one.counts, next)); setNeed(next) }
  const keep = () => { box.patch('quest', one.id, { name: name.trim() || one.name, about: about.trim() || undefined, need, minutes, per, ...(cut === cutOf(one) ? {} : { cut }) }); onClose() }
  return <form className="ws-quest-one" onSubmit={(event) => { event.preventDefault(); keep() }}>
    <PaperSheet cut={cut} need={need} have={need} is="open" />
    {fixed ? null : <PickCut value={cut} onPick={setCut} />}
    <label><span>{t.name}</span><Input value={name} maxLength={120} disabled={fixed} onChange={(event) => setName(event.target.value)} /></label>
    {eye ? <label><span>{t.about}</span><Input value={about} maxLength={200} disabled={fixed} onChange={(event) => setAbout(event.target.value)} /></label> : null}
    {fixed ? null : <div className="ws-quest-two"><QuantityStepper label={t.many} value={need} min={1} max={eye ? 12 : 1000} onValueChange={more} /><QuantityStepper label={t.minutes} value={minutes} min={1} max={6000} step={5} onValueChange={(n) => setMinutes(Math.max(1, Math.round(n || 1)))} /></div>}
    {fixed || per === 'once' || one.until ? null : <SegmentedControl label={t.often} value={per} onValueChange={(to) => setPer(to as QuestPer)} options={(['day', 'week', 'month'] as const).map((id) => ({ value: id, label: t[id] }))} />}
    <dl><div><dt>{t.who}</dt><dd>{whom(say, one, people, box.all('department'))}</dd></div><div><dt>{t.what}</dt><dd>{counted(say, one)}</dd></div><div><dt>{t.worth}</dt><dd>+{worthOf({ minutes, per }).points}</dd></div></dl>
    {fixed ? null : <><p className="ws-quest-do"><Button type="submit">{t.keep}</Button><Button type="button" variant="ghost" onClick={() => { takeOut(box, one); onClose() }}>{t.out}</Button></p><small>{t.outLine}</small></>}
  </form>
}
