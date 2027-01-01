// origin: siso build. The card that comes up on each page of the round: what whoever runs the business does here and how often, what the team does here, and who of them can.
import { useEffect, useMemo, useState } from 'react'
import { CircleHelp, Minus, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { SegmentedControl } from '@siso-blocks/bos/ui'
import { PagePicture } from '../base/art.tsx'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { Faces } from '../base/parts.tsx'
import { words } from '../base/words.ts'
import { useAs } from '../roles/door.ts'
import { useDuty, whenOf, type Duty } from './duties.ts'
import type { Stop } from './list.ts'
import { rightsOn } from './may.ts'
import { again, ahead, hush, keepQuiet, say, useVoice } from './voice.ts'
import { teamOf, whoOpens } from './whose.ts'

const useT = words(
  { you: 'You', team: 'Your team', here: 'What you do here', whose: 'Who does what on this page', less: 'Make it small', more: 'What do I do here?', none: 'Only you can open this page.', all: 'Everybody in the team can open it.', some: '{n} of the team can open it.', one: 'One of the team can open it.', morning: 'Every morning', day: 'Through the day', evening: 'At the end of the day', week: 'Every week', month: 'Every month', need: 'When you need it', once: 'Set up once', change: 'May change it', price: 'Sets the prices', add: 'May add, not change', mend: 'May change, not add', own: 'See only their own', look: 'Only look', again: 'Hear it again', hear: 'Hear it', quiet: 'Sound off', loud: 'Sound on' },
  { you: 'Bạn', team: 'Nhân viên', here: 'Bạn làm gì ở đây', whose: 'Ai làm gì trên trang này', less: 'Thu nhỏ', more: 'Tôi làm gì ở đây?', none: 'Chỉ mình bạn mở được trang này.', all: 'Cả nhóm mở được trang này.', some: '{n} người trong nhóm mở được trang này.', one: 'Một người trong nhóm mở được trang này.', morning: 'Mỗi sáng', day: 'Trong ngày', evening: 'Cuối ngày', week: 'Mỗi tuần', month: 'Mỗi tháng', need: 'Khi cần', once: 'Làm một lần', change: 'Được sửa', price: 'Đặt giá bán', add: 'Được thêm, không được sửa', mend: 'Được sửa, không được thêm', own: 'Chỉ thấy phần của mình', look: 'Chỉ xem', again: 'Nghe lại', hear: 'Nghe', quiet: 'Tắt tiếng', loud: 'Bật tiếng' },
)
/** It stays as somebody left it, from page to page. */
const kept = { small: false, side: 0 as 0 | 1 }

/** `then`: the page after this one. What is said there is fetched meanwhile. */
export function DutyCard({ stop, duty, then = '' }: { stop: Stop; duty: Duty; then?: string }) {
  const t = useT(), box = useBox(), me = useMe(), as = useAs(), [small, setSmall] = useState(kept.small), [picked, setPicked] = useState(kept.side)
  const owner = me.access === 'owner' && !as, side = owner ? picked : 1
  const who = useMemo(() => (owner ? whoOpens(box, stop.id) : []), [owner, box, stop.id]), all = useMemo(() => teamOf(box).length, [box])
  const lang = useHouse().lang === 'vi' ? 'vi' : 'en', { mine, looks, jobs } = useMemo(() => rightsOn(box, me, owner, stop.id, lang), [box, me, owner, stop.id, lang])
  const wordsOn = (is: Duty, rights: { mine: string[]; looks: boolean }) => [(rights.looks && is[2]) || is[side], ...rights.mine], said = wordsOn(duty, { mine, looks }), key = said.join(' ')
  const { files, hushed, talks, heard, asks } = useVoice(), voiced = files.has(said[0]!), after = useDuty(then, lang)
  // Once by itself, when the card comes up; quiet as soon as it is another one, or away.
  useEffect(() => { if (!voiced || hushed || small || heard === key) return; void say(said); return hush }, [voiced, hushed, small, key, asks])
  useEffect(() => { if (voiced && after) ahead(wordsOn(after, rightsOn(box, me, owner, then, lang))) }, [voiced, hushed, after, then, side])
  const turn = (next: boolean) => { kept.small = next; setSmall(next) }, pick = (next: 0 | 1) => { kept.side = next; setPicked(next) }
  if (small) return <button type="button" className="ws-every-card" data-small="" onClick={() => turn(false)}><CircleHelp aria-hidden="true" />{t.more}</button>
  return <aside className="ws-every-card" aria-label={owner ? t.whose : t.here}>
    <header><PagePicture id={stop.id} icon={stop.module.icon} size={52} /><div><b>{stop.label}</b><small>{t[whenOf(stop.id)]}</small></div><button type="button" aria-label={t.less} title={t.less} onClick={() => turn(true)}><Minus aria-hidden="true" /></button></header>
    {owner ? <SegmentedControl className="ws-every-whose" label={t.whose} value={side ? 'team' : 'you'} onValueChange={(next) => pick(next === 'team' ? 1 : 0)} options={[{ value: 'you', label: t.you }, { value: 'team', label: t.team }]} /> : null}
    <p key={`${stop.id}${side}`}>{said[0]}</p>
    {mine.length ? <p className="ws-every-mine">{mine.join(' ')}</p> : null}
    {voiced ? <div className="ws-every-voice" data-talks={talks || undefined}>
      <button type="button" onClick={again}>{heard === key || talks ? <RotateCcw aria-hidden="true" /> : <Play aria-hidden="true" />}{heard === key || talks ? t.again : t.hear}</button>
      <button type="button" aria-pressed={!hushed} onClick={() => keepQuiet(!hushed)}>{hushed ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}{hushed ? t.loud : t.quiet}</button>
    </div> : null}
    {side === 1 && jobs.length ? <dl className="ws-every-jobs">{jobs.map((one) => <div key={one.may}><dt>{t[one.may]}</dt><dd>{one.names.join(', ')}</dd></div>)}</dl> : null}
    {owner && side === 1 ? <footer>{who.length ? <Faces ids={who} size={26} most={5} /> : null}<span>{!who.length ? t.none : who.length === all ? t.all : who.length === 1 ? t.one : t.some.replace('{n}', String(who.length))}</span></footer> : null}
  </aside>
}
