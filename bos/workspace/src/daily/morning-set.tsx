// origin: siso build. Where the morning line goes and when, with the line itself as it would read this minute. Off until an owner switches it on.
import { useMemo, useState } from 'react'
import { Button, Field, Input, Select, Switch, TimeBox, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { useSending } from '../send/use-sending.ts'
import { lineSays, morningOf, roomsFor, USUAL_AT } from './morning.ts'
import { useClock } from './use.ts'

export const useMorningT = words(
  { title: 'Morning line', on: 'Send it every morning', at: 'At', room: 'To a room', noRoom: 'No room', email: 'To an e-mail address', telegram: 'To your Telegram group', now: 'As it reads now', keep: 'Keep', kept: 'Kept', where: 'Pick at least one place it goes to.', off: 'This way out is switched off. It waits until you switch it on.', open: 'Sending outside', here: 'E-mail and Telegram go out from a server.' },
  { title: 'Tin buổi sáng', on: 'Gửi mỗi sáng', at: 'Lúc', room: 'Vào nhóm', noRoom: 'Không gửi vào nhóm', email: 'Đến địa chỉ email', telegram: 'Đến nhóm Telegram của bạn', now: 'Nội dung lúc này', keep: 'Lưu', kept: 'Đã lưu', where: 'Chọn ít nhất một nơi nhận.', off: 'Kênh này đang tắt. Tin sẽ chờ đến khi bạn bật.', open: 'Gửi ra ngoài', here: 'Email và Telegram được gửi từ máy chủ.' })

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`, MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export function MorningSet({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useMorningT(), { currency, lang, morning: had } = useHouse(), { now } = useClock(), { toast } = useToast(), sending = useSending().now, rooms = useAll('room'), orders = useAll('order'), bills = useAll('bill'), payments = useAll('payment'), deeds = useAll('deed')
  const [on, setOn] = useState(had?.on ?? true), [time, setTime] = useState(clock(had?.at ?? USUAL_AT)), [room, setRoom] = useState(had?.room ?? ''), [email, setEmail] = useState(had?.email ?? ''), [telegram, setTelegram] = useState(!!had?.telegram)
  const ours = useMemo(() => roomsFor(box), [box, rooms]), lines = useMemo(() => morningOf(box, now), [box, now, orders, bills, payments, deeds]), [hours = NaN, minutes = NaN] = time.split(':').map(Number), at = hours * 60 + minutes, mail = email.trim()
  const ready = at >= 0 && at < 1440 && (!mail || MAIL.test(mail)) && (!on || !!room || !!mail || telegram), shut = (way: 'email' | 'telegram') => !!sending && !sending.rules.on[way]
  const keep = () => { if (!ready) return; box.patch('house', 'house', { morning: { ...(had?.last ? { last: had.last } : {}), on, at, by: box.me, ...(room ? { room } : {}), ...(mail ? { email: mail } : {}), ...(telegram ? { telegram } : {}) } }); toast({ type: 'success', title: t.kept }); onDone() }
  const closed = (way: 'email' | 'telegram', picked: boolean) => (picked && shut(way) ? <p className="dy-quiet">{t.off} <a href={to('settings', 'sending')}>{t.open}</a></p> : null)
  return (
    <div className="dy-form">
      <div><Switch checked={on} onCheckedChange={setOn} label={t.on} /></div>
      <label><span>{t.at}</span><TimeBox className="ws-box" value={time} onChange={(event) => setTime(event.target.value)} /></label>
      <label><span>{t.room}</span><Select className="ws-box" value={room} onChange={(event) => setRoom(event.target.value)}><option value="">{t.noRoom}</option>{ours.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></label>
      <Field label={t.email}>{(props) => <Input {...props} type="email" value={email} onChange={(event) => setEmail(event.target.value)} />}</Field>
      {closed('email', !!mail)}
      <div><Switch checked={telegram} onCheckedChange={setTelegram} label={t.telegram} /></div>
      {closed('telegram', telegram)}
      {!sending && (mail || telegram) && !box.source.sending ? <p className="dy-quiet">{t.here}</p> : null}
      <section><h2>{t.now}</h2><dl className="dy-sums">{lines.map((one) => { const [name, says] = lineSays(one, currency, lang); return <div key={one.is}><dt>{name}</dt><dd data-missing={one.missing}>{says}</dd></div> })}</dl></section>
      <ActionFoot stick note={on && !room && !mail && !telegram ? t.where : undefined}><Button disabled={!ready} onClick={keep}>{t.keep}</Button></ActionFoot>
    </div>
  )
}
