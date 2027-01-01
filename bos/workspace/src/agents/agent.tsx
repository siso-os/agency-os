// origin: siso build. One agent, on the same bones as everybody who works here (`people/page/`): its place, its face, what it is on and how
// to reach it. Under it what it did, half an hour to a bar and line by line, and what it may do on its own.
import { useState } from 'react'
import { Image, MessageCircle, Undo2 } from 'lucide-react'
import { Button, Switch, useToast } from '@siso-blocks/bos/ui'
import { PersonPart, PersonShell, useNow, type PersonFact } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { EditName, PickGround, PickIcon } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { count, dayStart, daysTo, gather, go, when, words } from '../base/words.ts'
import { NowAt } from '../live/here.tsx'
import { takeBackAll } from '../hands/answer.ts'
import { FUSE, HOURLY, isBlown, refused } from '../hands/fuse.ts'
import { directRoom } from '../talk/rooms.ts'
import { Connect } from './connect.tsx'
import { Mind } from './mind.tsx'
import { isOwner, may } from '../base/line.ts'
import { recordLearnAct } from '../learn/door.tsx'
import { PlaceOf } from '../people/page/place.tsx'
import { BossFace } from '../people/who.tsx'
import { zoneOf } from '../calendar/clock.ts'
import { Deeds } from './deed.tsx'
import { AgentFace } from './face.tsx'
import { Hours } from './hours.tsx'
import { moodOf } from './jobs.ts'
import { Money } from './purse.tsx'
import { Steps } from './steps.tsx'
import '../rules/rules.css'

const useT = words(
  { name: 'Name', role: 'What it looks after', icon: 'Its drawing', on: 'Working', off: 'Switched off', write: 'Write to it', did: 'What it did', things: 'thing|things in the last day', none: 'Nothing yet. What it does shows up here, and can be taken back.', today: 'Today', back: 'Take back all of it', left: 'Taken back, except what somebody has changed since.', gone: 'Taken back', month: 'This month', stops: 'When it stops', hourly: 'Most it does in an hour', fuse: 'Refused one after the other', times: '{n} time|{n} times', blown: '{n} of its wishes were refused one after the other, so it stopped.', on_: 'Let it go on', now: 'Right now', rests: 'Waiting for work', held: 'Everything is on hold', boss: 'Answers to', day: 'The last day', dayNone: 'Nothing yet', done: 'thing done|things done', asks: 'waits for a yes|wait for a yes', cover: 'Change its place' },
  { name: 'Tên', role: 'Phụ trách việc gì', icon: 'Hình của trợ lý', on: 'Đang làm việc', off: 'Đã tắt', write: 'Nhắn cho trợ lý', did: 'Đã làm gì', things: 'việc trong một ngày qua', none: 'Chưa có gì. Việc trợ lý làm sẽ hiện ở đây và có thể rút lại.', today: 'Hôm nay', back: 'Rút lại tất cả', left: 'Đã rút lại, trừ những gì có người đã sửa từ lúc đó.', gone: 'Đã rút lại', month: 'Tháng này', stops: 'Khi nào dừng', hourly: 'Tối đa trong một giờ', fuse: 'Bị từ chối liên tiếp', times: '{n} lần', blown: '{n} đề nghị liên tiếp bị từ chối nên trợ lý đã dừng.', on_: 'Cho làm tiếp', now: 'Lúc này', rests: 'Đang chờ việc', held: 'Mọi việc đang tạm dừng', boss: 'Cấp trên', day: 'Một ngày qua', dayNone: 'Chưa có gì', done: 'việc đã làm', asks: 'việc chờ duyệt', cover: 'Đổi cảnh' },
)

export function AgentPage({ agent }: { agent: Person }) {
  const box = useBox(), t = useT(), me = useMe(), house = useHouse(), now = useNow(30_000), jobs = useAll('job'), { toast } = useToast(), [most, setMost] = useState(12), owner = isOwner(me), above = may(box, me.id, 'switch', agent.id), set = (part: Partial<Person>) => box.patch('person', agent.id, part)
  const deeds = useAll('deed').filter((one) => one.by === agent.id).sort((a, z) => z.at - a.at), days = [...gather(deeds.slice(0, most), (one) => String(dayStart(one.at)))]
  const no = refused(box, agent), blown = isBlown(box, agent)
  const undo = (day: number) => { const how = takeBackAll(box, agent.id, day); toast({ title: how.left ? t.left : t.gone }) }
  const lately = deeds.filter((one) => one.at > now - 86_400_000), waits = lately.filter((one) => one.state === 'asks').length, made = lately.filter((one) => one.state === 'done').length
  const facts: PersonFact[] = [
    { id: 'now', label: t.now, value: <span className="ws-right-now">{house.still || agent.off ? null : <NowAt who={agent.id} go />}<span>{house.still ? t.held : agent.off ? t.off : t.rests}</span></span> },
    { id: 'boss', label: t.boss, value: <BossFace person={agent} /> },
    { id: 'day', label: t.day, value: <span>{[made ? count(made, t.done) : '', waits ? count(waits, t.asks) : ''].filter(Boolean).join(', ') || t.dayNone}</span> },
  ]
  return (
    <div className="ws-rise ws-doc-scroll ws-person ws-agent-page" data-off={agent.off || house.still || undefined}>
      <PersonShell label={agent.name}
        place={<PlaceOf cover={agent.cover} who={agent.id} zone={zoneOf(box) || 'UTC'} now={now} />}
        tools={owner ? <Pop label={t.cover} align="end" className="ws-pop-grounds" trigger={<button type="button" className="ws-place-do" aria-label={t.cover} title={t.cover}><Image aria-hidden="true" /></button>}><PickGround business value={agent.cover} onPick={(cover) => set({ cover })} /></Pop> : null}
        face={<span className="ws-agent-hero-mark"><AgentFace person={agent} size={152} state={moodOf(box, agent, jobs, house.still)} full />{owner ? <PickIcon icon={agent.icon} or="Bot" size={16} label={t.icon} className="ws-agent-edit-icon" onPick={(icon) => set({ icon })} /> : null}</span>}
        name={<EditName value={agent.name} label={t.name} placeholder={t.name} readOnly={!owner} onChange={(name) => { if (name.trim()) set({ name: name.trim() }) }} />}
        role={<EditName value={agent.role} label={t.role} placeholder={t.role} readOnly={!owner} onChange={(role) => set({ role })} />}
        ways={<><Button onClick={() => go('talk', directRoom(box, agent.id).id)}><MessageCircle aria-hidden="true" />{t.write}</Button><span className="ws-rule-on ws-agent-on" data-on={!agent.off || undefined}><Switch checked={!agent.off} disabled={!above} label={agent.off ? t.off : t.on} onCheckedChange={(on: boolean) => { set({ off: on ? undefined : true }); if (!on) recordLearnAct(box, 'agent_off') }} /></span></>}
        facts={facts}
        side={<>
          <PersonPart id="month" title={t.month}><Money agent={agent.id} now={now} {...(owner ? { onSet: (budget: number | undefined) => set({ budget }) } : {})} /></PersonPart>
          <div className="ws-agent-in"><Mind agent={agent} /><Connect agent={agent} /></div>
        </>}>
        <PersonPart id="did" title={t.did}><Hours deeds={deeds} now={now} label={t.things} hours /></PersonPart>
        <div className="ws-agent-in">
          <section>
            {days.length ? days.map(([day, list], n) => <div key={day} className="ws-agent-day"><h2>{daysTo(Number(day)) ? when(Number(day)).replace(/^./, (first) => first.toUpperCase()) : t.today}{above && !n && list.filter((one) => one.state === 'done').length > 1 ? <button type="button" className="ws-quiet" onClick={() => undo(Number(day))}><Undo2 aria-hidden="true" />{t.back}</button> : null}</h2><Deeds deeds={list} /></div>) : <p className="ws-none">{t.none}</p>}
            {deeds.length > most ? <button type="button" className="ws-quiet" onClick={() => setMost(most + 60)}>{count(deeds.length - most, '+')}</button> : null}
          </section>
          <Steps agent={agent} owner={owner} />
          <section className="ws-agent-stops"><h2>{t.stops}</h2>{blown ? <p role="status">{t.blown.replace('{n}', String(no))}{owner ? <Button size="sm" onClick={() => set({ lit: Date.now() })}>{t.on_}</Button> : null}</p> : null}{([['hourly', HOURLY], ['fuse', FUSE]] as const).map(([key, usual]) => <label key={key}><span>{t[key]}</span><input key={agent[key] ?? usual} className="ws-box" type="number" inputMode="numeric" min={1} max={key === 'fuse' ? 50 : 5000} disabled={!owner} defaultValue={agent[key] ?? usual} onBlur={(event) => { const n = Math.round(Number(event.target.value)); if (n >= 1 && n <= (key === 'fuse' ? 50 : 5000) && n !== (agent[key] ?? usual)) set({ [key]: n === usual ? undefined : n }); else event.target.value = String(agent[key] ?? usual) }} /></label>)}</section>
        </div>
      </PersonShell>
    </div>
  )
}
