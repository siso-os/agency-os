// origin: siso build. Saying thank you: the card itself lies on the page while it is written on, with the picture it will hang with.
import { useState } from 'react'
import { ArrowLeft, Check, Heart } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Confetti } from '@siso-blocks/bos'
import { Living } from '@siso-blocks/bos/cards'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, useOne } from '../base/box.ts'
import { go, to, words } from '../base/words.ts'
import { firstName } from '../people/who.tsx'
import { fold } from '../base/words.ts'
import { MARKS } from './marks.ts'
import { Sheet } from './thanks.tsx'
import { useLater } from './use-later.ts'
import { thank } from './wall.ts'

const useT = words(
  { back: 'Wins', title: 'Say thanks', who: 'Pick a teammate', find: 'Find somebody', what: 'Choose a card', write: 'What did they do? Say it in your own words.', give: 'Hang it on the wall', first: 'Choose who it is for', room: 'Also post to team chat', done: 'It hangs on the wall.' },
  { back: 'Thành tích', title: 'Nói cảm ơn', who: 'Chọn đồng nghiệp', find: 'Tìm người', what: 'Chọn thiệp', write: 'Họ đã làm gì? Hãy nói bằng lời của bạn.', give: 'Treo lên tường', first: 'Chọn người nhận', room: 'Gửi cả vào nhóm chat', done: 'Đã treo lên tường.' },
)
const MANY = 11
export function Give({ to: first }: { to?: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), me = useMe(), all = useAll('person').filter((one) => one.id !== me.id && !one.left && one.access !== 'guest'), room = useOne('room', 'everyone')
  const [chosen, setChosen] = useState<string[]>(() => (first && box.one('person', first) ? [first] : [])), [text, setText] = useState(''), [mark, setMark] = useState(MARKS[0]!.mark as string), [asked, setAsked] = useState(''), [too, setToo] = useState(true), [given, setGiven] = useState<string>()
  const near = [...all].sort((a, z) => Number(chosen.includes(z.id)) - Number(chosen.includes(a.id)) || Number(!!a.agent) - Number(!!z.agent) || Number(z.team === me.team) - Number(a.team === me.team) || a.name.localeCompare(z.name)), shown = near.filter((one) => fold(one.name).includes(fold(asked))).slice(0, MANY)
  const one = { by: me.id, to: chosen, words: text, mark }
  useLater(given ? 1100 : undefined, () => { go('wins', 'at', given) })
  const give = () => { if (chosen.length && !given) setGiven(thank(box, one, { room: too ? room?.id : undefined, lang }).id) }
  return <div className="ws-thank"><form data-given={given ? '' : undefined} onSubmit={(event) => { event.preventDefault(); give() }}>
    <a data-up="" className="ws-thank-back" href={to('wins')}><ArrowLeft aria-hidden="true" />{t.back}</a>
    <div className="ws-thank-card"><Sheet large one={one} words={<textarea aria-label={t.write} placeholder={t.write} maxLength={320} value={text} autoFocus={!!first} onChange={(event) => setText(event.target.value)} />} />{given ? <Confetti pieces={80} /> : null}</div>
    <div className="ws-thank-side">
      <h1>{t.title}</h1>
      <section><h2>{t.who}{all.length > MANY ? <input className="ws-box" value={asked} placeholder={t.find} aria-label={t.find} onChange={(event) => setAsked(event.target.value)} /> : null}</h2>
        <ul className="ws-thank-who">{shown.map((each) => { const on = chosen.includes(each.id); return <li key={each.id}><button type="button" aria-pressed={on} onClick={() => setChosen(on ? chosen.filter((id) => id !== each.id) : [...chosen, each.id])}><Who person={each} size={56} />{on ? <i><Check aria-hidden="true" /></i> : null}<span>{firstName(each)}</span></button></li> })}</ul></section>
      <section><h2>{t.what}</h2><ul className="ws-thank-what">{MARKS.map((each) => <li key={each.mark}><button type="button" aria-pressed={mark === each.mark} onClick={() => setMark(each.mark)}><Living name={each.card} /><span>{each[lang]}</span></button></li>)}</ul></section>
      <footer><Button type="submit" disabled={!chosen.length || !!given}><Heart aria-hidden="true" />{given ? t.done : chosen.length ? t.give : t.first}</Button>{room ? <label><input type="checkbox" checked={too} onChange={(event) => setToo(event.target.checked)} />{t.room}</label> : null}</footer>
    </div>
  </form></div>
}
