// origin: workspace. A private nudge or a pause for the team. Send uses the same choices.
import { useId, useState } from 'react'
import { AlarmClock, ChevronDown, CalendarDays } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { WhenBox } from '@siso-blocks/bos/ui'
import { HOUR } from '../base/clock.ts'
import { useHouse } from '../base/box.ts'
import { Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { moments } from '../calendar/api.ts'
import { clockPlace, inTwoDays, localInput, picked, type Plan } from './later.ts'

const useT = words({
  scope: 'Who is this for?', presets: 'Suggested times', me: 'For me', team: 'For everybody', private: 'Only I get a reminder. The team still sees this conversation.', shared: 'Hide it for everyone until then. A reply brings it back sooner.',
  hour: 'In 1 hour', evening: 'This afternoon', tomorrow: 'Tomorrow morning', monday: 'Monday', pick: 'Pick a time', set: 'Set reminder', aside: 'Put aside',
  invalid: 'Choose a future time that exists in this time zone.', quick: 'Send and remind me in 2 days', options: 'Send and choose a follow-up', sending: 'Send now and follow up', send: 'Send now',
}, {
  scope: 'Dành cho ai?', presets: 'Giờ gợi ý', me: 'Cho tôi', team: 'Cho mọi người', private: 'Chỉ tôi nhận lời nhắc. Nhóm vẫn thấy cuộc trò chuyện này.', shared: 'Ẩn với mọi người đến lúc đó. Tin nhắn mới sẽ đưa cuộc trò chuyện trở lại sớm hơn.',
  hour: 'Sau 1 giờ', evening: 'Chiều nay', tomorrow: 'Sáng mai', monday: 'Thứ Hai', pick: 'Chọn giờ', set: 'Đặt lời nhắc', aside: 'Để sau',
  invalid: 'Chọn giờ hợp lệ trong tương lai theo múi giờ này.', quick: 'Gửi và nhắc tôi sau 2 ngày', options: 'Gửi và chọn giờ nhắc', sending: 'Gửi ngay và theo dõi sau', send: 'Gửi ngay',
})

export function ChooseLater({ choose, sending = false }: { choose: (plan: Plan) => void; sending?: boolean }) {
  const t = useT(), { zone, lang } = useHouse(), now = useNow(30_000), options = moments(now, zone, 16)
  const group = useId(), place = clockPlace(zone, now, lang === 'vi')
  const [mine, setMine] = useState(true), [custom, setCustom] = useState(false)
  const [value, setValue] = useState(() => localInput(options.find(([key]) => key === 'tomorrow')![1], zone))
  const [invalid, warn] = useState(false)
  const pick = (until?: number) => {
    if (!until || until <= Date.now()) { warn(true); return }
    choose({ mine, until })
  }
  return <div className="ws-put-off">
    {sending && <strong>{t.sending}</strong>}
    <div className="ws-put-off-for" role="radiogroup" aria-label={t.scope}>
      <label><input type="radio" name={group} checked={mine} onChange={() => setMine(true)} />{t.me}</label>
      <label><input type="radio" name={group} checked={!mine} onChange={() => setMine(false)} />{t.team}</label>
    </div>
    <p aria-live="polite">{mine ? t.private : t.shared}</p>
    {place && <small>{place}</small>}
    {!custom && options.map(([key, until]) => <button type="button" key={key} onClick={() => pick(key === 'hour' ? Date.now() + HOUR : until)}>
      <span>{t[key]}</span><time>{localInput(until, zone).slice(11)}</time>
    </button>)}
    {!custom ? <button type="button" onClick={() => setCustom(true)}>{t.pick}<CalendarDays size={18} aria-hidden="true" /></button> : <>
      <div className="ws-time-heading"><strong>{t.pick}</strong><button type="button" onClick={() => { setCustom(false); warn(false) }}>{t.presets}</button></div>
      <WhenBox autoFocus className="ws-box" aria-label={t.pick} value={value} min={localInput(now, zone).slice(0, 10)} onValueChange={next => { setValue(next); warn(false) }} />
      <button className="ws-do" type="button" onClick={() => pick(picked(value, zone, Date.now()))}>{sending ? t.send : mine ? t.set : t.aside}</button>
    </>}
    {invalid && <p role="alert">{t.invalid}</p>}
  </div>
}
export function SendLater({ send }: { send: (plan: Plan) => void }) {
  const t = useT(), { zone } = useHouse()
  return <div className="ws-follow">
    <button type="button" onClick={() => send({ mine: true, until: inTwoDays(Date.now(), zone) })}><AlarmClock size={16} aria-hidden="true" />{t.quick}</button>
    <Pop quietFocus label={t.options} align="end" side="top" className="ws-put-off-pop" trigger={<button type="button" aria-label={t.options} data-tip={t.options}><ChevronDown size={18} aria-hidden="true" /></button>}>
      {close => <ChooseLater sending choose={plan => { close(); send(plan) }} />}
    </Pop>
  </div>
}
