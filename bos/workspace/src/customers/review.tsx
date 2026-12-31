// origin: siso build. What a buyer wrote about a thing, and said the shop may show: read here, put into the shop or kept out with a reason, and answered.
import { useMemo, useState, type FormEvent } from 'react'
import { Button, dateFormat, Field, intlLocale, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useShots } from '../base/use-shots.ts'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import type { Order } from '../base/model.ts'
import { go, words } from '../base/words.ts'
import { reply, show, waitsIn } from '../found/heard.ts'
import { howWords } from '../outside/how.ts'
import { fill, numbered } from '../till/said.ts'
import { isOwn, mainOf } from './how.ts'

const useT = words(
  { read: 'To read for the shop', open: 'Read', put: 'Show in the shop', out: 'Leave it out', back: 'Take it out of the shop', why: 'Why is it left out?', whyLine: 'The page of the thing says that one was read and is not shown. This reason stays with us.', needWhy: 'Write down why.', own: 'This was your sale, so somebody else says no to it.', stands: 'In the shop', held: 'Not shown: {why}', waits: 'Still to be read', by: '{who}, {day}', answer: 'Our answer', answerLine: 'It stands under their words, for everybody.', keep: 'Keep the answer', change: 'Change the answer', shown: 'It stands in the shop now.', left: 'It is left out, and the page says so.', kept: 'The answer is kept.', photo: 'Picture from {who}', stop: 'Never mind', undo: 'Undo' },
  { read: 'Cần đọc để đăng', open: 'Đọc', put: 'Đăng lên cửa hàng', out: 'Không đăng', back: 'Gỡ khỏi cửa hàng', why: 'Vì sao không đăng?', whyLine: 'Trang sản phẩm ghi rõ có một ý kiến đã đọc và không đăng. Lý do này chỉ nội bộ biết.', needWhy: 'Hãy ghi lý do.', own: 'Đây là đơn bạn bán, nên người khác mới được quyết định không đăng.', stands: 'Đang đăng', held: 'Không đăng: {why}', waits: 'Đang chờ đọc', by: '{who}, {day}', answer: 'Trả lời của cửa hàng', answerLine: 'Hiện ngay dưới lời của khách, ai cũng đọc được.', keep: 'Lưu câu trả lời', change: 'Sửa câu trả lời', shown: 'Đã đăng lên cửa hàng.', left: 'Không đăng, và trang sản phẩm có ghi rõ.', kept: 'Đã lưu câu trả lời.', photo: 'Ảnh của {who}', stop: 'Thôi', undo: 'Hoàn tác' },
)
export function ToRead({ sell }: { sell: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), orders = useAll('order'), all = useMemo(() => waitsIn(box), [box, orders])
  if (!all.length) return null
  return <section><h2>{t.read}<small>{numbered(all.length)}</small></h2><ul className="ws-cust-rows">{all.map((one) => <li key={one.id}><button type="button" onClick={() => go('customers', 'how', one.id)}><Two who={one.who} top={one.who} under={[mainOf(one), howWords(lang === 'vi')[one.asked!.score! - 1], one.asked!.words].filter(Boolean).join(' · ')} /></button>{sell ? <Button variant="outline" size="sm" onClick={() => go('customers', 'how', one.id)}>{t.open}</Button> : null}</li>)}</ul></section>
}
/** Where it is with the shop, in a word, and the way to it. */
export function Standing({ one }: { one: Order }) {
  const t = useT(), said = one.asked!.show
  return <button type="button" className="ws-cust-all" onClick={() => go('customers', 'how', one.id)}>{!said ? t.waits : said.yes ? t.stands : fill(t.held, { why: said.why ?? '' })}</button>
}
export function Review({ one, sell }: { one: Order; sell: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), people = usePeople(), asked = one.asked!, own = useShots(asked.photos), [why, setWhy] = useState(''), [asks, setAsks] = useState(false), [none, setNone] = useState(false), [line, setLine] = useState(asked.reply?.words ?? ''), [writes, setWrites] = useState(false)
  const undo = { label: t.undo, onClick: () => { box.undo() } }, put = () => { if (!show(box, one.id, true)) toast({ type: 'success', title: t.shown, action: undo }) }
  const out = (event: FormEvent) => { event.preventDefault(); if (show(box, one.id, false, why)) return setNone(true); setAsks(false); toast({ type: 'success', title: t.left, action: undo }) }
  const keep = (event: FormEvent) => { event.preventDefault(); if (reply(box, one.id, line)) return; setWrites(false); toast({ type: 'success', title: t.kept, action: undo }) }
  const said = asked.show, when = (at: number) => dateFormat(intlLocale(lang), { day: 'numeric', month: 'long', year: 'numeric' }).format(at), mine = isOwn(one, box.me)
  return (
    <div className="ws-cust-review">
      <header><b>{howWords(lang === 'vi')[asked.score! - 1]}</b><span className="ws-cust-soft">{mainOf(one)}, {when(asked.got!)}</span></header>
      {asked.words ? <blockquote>{asked.words}</blockquote> : null}
      {asked.photos?.length ? <ul>{asked.photos.map((ref) => <li key={ref}>{own[ref] ? <a href={own[ref]} target="_blank" rel="noreferrer"><img src={own[ref]} alt={fill(t.photo, { who: one.who })} /></a> : <i />}</li>)}</ul> : null}
      {said ? <p className="ws-cust-line"><b>{said.yes ? t.stands : fill(t.held, { why: said.why ?? '' })}</b> <span className="ws-cust-soft">{fill(t.by, { who: people.get(said.by)?.name ?? '', day: when(said.at) })}</span></p> : null}
      {!sell ? null : asks ? <form onSubmit={out}><Field label={t.why} help={t.whyLine} {...(none ? { error: t.needWhy } : {})}>{(part) => <Textarea {...part} rows={2} value={why} autoFocus onChange={(event) => { setWhy(event.target.value); setNone(false) }} />}</Field><p className="ws-cust-acts"><Button type="submit">{t.out}</Button><Button type="button" variant="ghost" onClick={() => setAsks(false)}>{t.stop}</Button></p></form>
        : <><p className="ws-cust-acts">{said?.yes ? null : <Button onClick={put}>{t.put}</Button>}{said && !said.yes || mine ? null : <Button variant="outline" onClick={() => setAsks(true)}>{said?.yes ? t.back : t.out}</Button>}</p>{mine && !said ? <p className="ws-cust-soft">{t.own}</p> : null}</>}
      {sell && (writes || !asked.reply) && !asks ? <form onSubmit={keep}><Field label={t.answer} help={t.answerLine}>{(part) => <Textarea {...part} rows={3} value={line} onChange={(event) => setLine(event.target.value)} />}</Field><p className="ws-cust-acts"><Button type="submit" variant="outline" disabled={!line.trim() && !asked.reply}>{t.keep}</Button></p></form>
        : asked.reply ? <div><p className="ws-cust-line"><b>{t.answer}</b></p><p className="ws-cust-said">{asked.reply.words}</p>{sell && !asks ? <Button variant="ghost" size="sm" onClick={() => setWrites(true)}>{t.change}</Button> : null}</div> : null}
    </div>
  )
}
