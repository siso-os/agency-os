// origin: siso build. Who still has to hear something about their visit, one press each: a free time first, then what is nearest.
import { useRef, useState } from 'react'
import { CheckCheck, ChevronLeft, Mail, MessageCircle, MessageSquareText, Send } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { Moment } from '../base/art.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { to, words } from '../base/words.ts'
import { digits, numberOf } from '../base/phones.ts'
import { afterwards, handOn } from '../remind/hands.ts'
import { sendIt, toTell, wasTold, type Due } from './tell.ts'
import { addressFor } from '../doors/use-window.ts'

const useT = words(
  { back: 'Outside', title: 'Tell them', none: 'Everybody knows what they need to know.', remind: 'Their visit is near', late: 'We run late', held: 'A time came free', whatsapp: 'WhatsApp', sms: 'Text message', mail: 'Email', send: 'Send', all: 'Send', stop: 'Asked not to be written to', no: 'No number and no address', done: 'They know', open: 'Open' },
  { back: 'Trang khách', title: 'Báo cho khách', none: 'Mọi người đều đã biết điều cần biết.', remind: 'Sắp đến giờ hẹn', late: 'Mình đang trễ', held: 'Có giờ trống', whatsapp: 'WhatsApp', sms: 'Tin nhắn', mail: 'Email', send: 'Gửi', all: 'Gửi', stop: 'Không muốn nhận tin', no: 'Không có số hay địa chỉ', done: 'Khách đã biết', open: 'Mở' },
)
const keyOf = (one: Due) => `${one.what} ${one.visit.id}`
export function Tell() {
  const t = useT(), box = useBox(), house = useHouse(), now = useNow(30_000), list = useRef<HTMLOListElement>(null), [sentKey, setSentKey] = useState(0); useAll('visit'); useAll('day'); useAll('thread'); useAll('offer')
  const all = toTell(box, now, (key) => addressFor(box, key)), talk = all.filter((one) => one.way === 'talk')
  const byHand = (one: Due) => { const next = all[all.indexOf(one) + 1]; afterwards(() => { wasTold(box, one); handOn(list.current, next && keyOf(next)) }) }
  return (
    <div className="ws-sheet ws-out ws-out-when">
      <header className="ws-out-name"><a data-up="" className="ws-quiet" href={to('outside')} aria-label={t.back}><ChevronLeft aria-hidden="true" /></a><h1>{t.title}</h1>{sentKey ? <Moment key={sentKey} name="sent" size={28} tone="action" playKey={sentKey} /> : null}<span className="ws-out-gap" />{talk.length > 1 ? <Do icon={<Send aria-hidden="true" />} label={`${t.all} ${talk.length}`} onClick={() => { box.together(() => { for (const one of talk) sendIt(box, one, box.me) }); setSentKey(Date.now()) }} /> : null}</header>
      {all.length ? <ol className="ws-out-tell" ref={list}>{all.map((one) => {
        const { visit, thread } = one, mail = thread.who.handle?.includes('@') ? thread.who.handle : undefined, phone = thread.who.phone, body = encodeURIComponent(one.words), said = () => byHand(one)
        return <li key={keyOf(one)} data-key={keyOf(one)} data-what={one.what}><div><small>{t[one.what]}</small><a href={to('inbox', thread.id)}><b>{visit.name}</b></a><p>{one.words}</p></div>
          <div className="ws-out-by">{one.way === 'stop' ? <small>{t.stop}</small> : one.way === 'talk' ? <button type="button" className="ws-do" data-go="" onClick={() => { sendIt(box, one, box.me); setSentKey(Date.now()) }}><Send aria-hidden="true" /><span>{t.send}</span></button> : <>
            {phone ? <a data-go="" className="ws-do" href={`https://wa.me/${digits(numberOf(box, phone))}?text=${body}`} target="_blank" rel="noreferrer" onClick={said}><MessageCircle aria-hidden="true" /><span>{t.whatsapp}</span></a> : null}
            {phone ? <a className="ws-quiet" href={`sms:${phone.replace(/[^\d+]/g, '')}?&body=${body}`} aria-label={`${t.sms}: ${visit.name}`} title={t.sms} onClick={said}><MessageSquareText aria-hidden="true" /></a> : null}
            {mail ? <a {...(phone ? { className: 'ws-quiet' } : { className: 'ws-do', 'data-go': '' })} href={`mailto:${mail}?subject=${encodeURIComponent(house.name)}&body=${body}`} aria-label={`${t.mail}: ${visit.name}`} title={t.mail} onClick={said}><Mail aria-hidden="true" />{phone ? null : <span>{t.mail}</span>}</a> : null}
            {phone || mail ? null : <small>{t.no}</small>}</>}
            <button type="button" className="ws-quiet" aria-label={`${t.done}: ${visit.name}`} title={t.done} onClick={() => wasTold(box, one)}><CheckCheck aria-hidden="true" /></button></div></li>
      })}</ol> : <p className="ws-out-none"><CheckCheck aria-hidden="true" />{t.none}</p>}
    </div>
  )
}
