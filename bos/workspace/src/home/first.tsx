// origin: siso build. The one thing to do now, in large type: what it is, why it stands first, and its one button. Done, the next one moves up. Nothing
// left: a calm sentence, and one good thing from yesterday. What could not be read is said, and never passes for "nothing waits".
import { useMemo, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Rolled } from '../base/rolled.tsx'
import { Picture } from '../base/picture.tsx'
import { AskFace } from '../yes/face.tsx'
import { GraceRing, useNow } from '@siso-blocks/bos'
import { asksAgain, restockNow } from '../asks-late.ts'
import { goingOf, lastAnswered } from '../answering.ts'
import { ListEnd } from '../base/work-ends.tsx'
import { useArrival } from './spotlight.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { useQuietSince } from '../base/reading.ts'
import { Unread } from '../base/reading.tsx'
import { to, words } from '../base/words.ts'

import { CatchButton } from '../talk/catch-button.tsx'
import { useHas, useNames, useNeeds } from '../modules.tsx'
import { isWhole } from '../needs.ts'
import { askKeys, moved, queue, takeIt, useAnswer } from './answer.ts'
import { lineOf } from './heaps.ts'
import { goodOf, momentOf } from './moment.ts'
import { Says } from './says.tsx'
import { sentenceOf, whyFirst } from './sentence.ts'
import { HAND, useMoved, useStill } from './still.ts'
import './first.css'

const useT = words(
  { today: 'Open my day', find: 'Find something', now: 'First now', clear: 'Nothing needs you right now.', last: 'That was the last one.', going: 'Your last answer is on its way.', not: 'What waits for you could not be read.', part: 'Not everything could be read: {what}.', coming: 'Looking at what waits for you' },
  { today: 'Xem ngày của tôi', find: 'Tìm kiếm', now: 'Làm trước tiên', clear: 'Lúc này không có gì cần bạn.', last: 'Vậy là xong việc cuối cùng.', going: 'Câu trả lời cuối của bạn đang được gửi.', not: 'Chưa đọc được những gì đang chờ bạn.', part: 'Có phần chưa đọc được: {what}.', coming: 'Đang xem có gì chờ bạn' },
)
/** Keep a first visit neutral unless the person actually answered the last item. */
function Clear({ good }: { good?: { words: string; href?: string } }) {
  const t = useT(), has = useHas(), box = useBox(), [won] = useState(() => Date.now() - lastAnswered() < 5_000)
  const action = good?.href ? <a href={good.href}>{good.words}</a> : has('day') ? <a href={to('day')}>{t.today}</a>
    : <button type="button" onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))}>{t.find}</button>
  return <section className="ws-first" data-calm="" data-won={won || undefined}>
    <ListEnd small place="needs" state={!won && momentOf(box) === 'first' ? 'new' : 'done'} line={won ? t.last : t.clear} action={action} />
  </section>
}
/** What is missing from the list, wherever the list is shown. Nothing missing: nothing. */
export function Missing() {
  const t = useT(), needs = useNeeds(), since = useQuietSince(), name = useNames(), box = useBox(), lost = needs.is === 'lost' || needs.unread.length > 0
  if (needs.is === 'coming' && !lost && since === null) return null
  return isWhole(needs, since) ? null : <p className="ws-first-missing">{needs.unread.length ? <span>{t.part.replace('{what}', needs.unread.map(name).filter(Boolean).join(', '))}</span> : lost ? <span>{t.not}</span> : null}<Unread since={since} onAgain={() => { asksAgain(); box.source.line?.again() }} /></p>
}
const usePanel = words(
  { title: 'Needs you', stock: '{n} products are running low', single: 'One product is running low', order: 'Review restock order', more: 'and {n} more', undo: 'Undo', last: 'Undo last', answered: '{n} answered' },
  { title: 'Cần bạn', stock: '{n} mặt hàng sắp hết', single: 'Một mặt hàng sắp hết', order: 'Xem đơn nhập hàng', more: 'và {n} mặt hàng khác', undo: 'Rút lại', last: 'Rút lại lần cuối', answered: 'Đã trả lời {n} mục' },
)
/** A client's own Home from before 30 Dec 2026 still hands over `opening` and `review`. Both are taken and no longer change anything. */
export function First(_: { opening?: boolean; review?: string } = {}) {
  const has = useHas()
  return <><FirstRequest/>{has('talk') && <CatchButton home/>}</>
}
function FirstRequest() {
  const t = useT(), text = usePanel(), box = useBox(), { lang } = useHouse(), needs = useStill(), since = useQuietSince(), people = usePeople(), now = useNow(60_000), onSay = useAnswer()
  const { first: one, next, recent } = queue(box, needs), last = recent.at(-1), list = useMoved(one?.id ?? '', moved), began = useRef<string | undefined>(undefined)
  const { from, arrive } = useArrival(), until = useRef(0)
  const good = useMemo(() => (one ? undefined : goodOf(box, lang, now)), [one, box, lang, now, people])
  const stock = useMemo(() => one?.of === 'tables' && one.id.startsWith('order ') ? restockNow(box, one.id) : undefined, [box, one])
  if (!one && !last) {
    if (needs.is === 'coming') return <section className="ws-first" data-calm="" aria-busy="true"><p className="ws-first-why">{t.coming}</p></section>
    if (!isWhole(needs, since)) return <section className="ws-first" data-calm="" aria-live="polite"><div><h2>{t.not}</h2><Missing /></div></section>
    if (goingOf(box).size) return <section className="ws-first" data-calm="" aria-live="polite"><div><h2>{t.going}</h2></div></section>
    return <Clear good={good} />
  }
  began.current ??= one?.id
  const extra = stock ? stock.count - stock.goods.length : 0, details = one && lineOf(box, one)
  const undo = recent.length > 1 ? text.last : text.undo
  const receipt = last && (recent.length === 1 ? [last.title, last.label].join(' · ') : recent.every(each => each.label === last.label) ? [recent.length, last.label.toLocaleLowerCase(lang)].join(' ') : text.answered.replace('{n}', String(recent.length)))
  return <section className="ws-first ws-first-stage" data-rank={one?.rank} aria-label={text.title} aria-live="polite" data-asks="" tabIndex={-1} onKeyDown={askKeys} ref={list} {...HAND}>
    <div className="ws-first-one" data-next={one && one.id !== began.current || undefined} data-row={one?.id} data-said={one && goingOf(box).get(one.id)} data-stock={stock ? '' : undefined}>
      <div className="ws-first-art">
        <div className="ws-first-subject" key={one?.id} ref={arrive}>
          {stock ? stock.goods.map(item => <Picture key={item.id} src={item.src} name={item.name} small soon />) : one ? <AskFace id={one.id} href={one.href} by={one.by} warns={one.rank === 'loss'} size={132} /> : null}
        </div>
        {last ? <div className="ws-first-back"><span>{receipt}</span><Button key={last.one.id} size="sm" variant="ghost" data-undo="" aria-label={undo + ': ' + last.title} onClick={() => takeIt(last.one.id)}><GraceRing ms={8000} gone={Date.now() - last.at} size={16} />{undo}</Button></div> : null}
      </div>
      <div className="ws-first-copy" onClickCapture={event => {
        if (performance.now() < until.current) { event.preventDefault(); event.stopPropagation() }
      }}>
        <div className="ws-first-total">{text.title} <Rolled id="stage-count" value={needs.yours.length} /></div>
        {one ? <>
          <h2><a href={one.href}>{stock ? stock.count === 1 ? text.single : text.stock.replace('{n}', String(stock.count)) : sentenceOf(box, one, lang)}</a></h2>
          {details?.sum ? <strong>{details.sum}</strong> : null}
          <p>{stock ? [stock.goods.map(item => item.name).join(' · '), extra ? text.more.replace('{n}', String(extra)) : ''].join(' ') : one.of === 'time' && !box.one('leave', one.id) && one.line ? one.line : whyFirst(box, one, next, lang, now)}</p>
          {stock ? <Button render={<a href={one.href} />} nativeButton={false}>{text.order}<ArrowRight aria-hidden="true" /></Button> :
            <Says key={one.id} one={one} large onSay={say => {
              const accepted = onSay(one, say, list.current ?? undefined)
              if (accepted && !one[say]?.now) { until.current = performance.now() + 400; from(next?.id) }
              return accepted
            }} />}
        </> : <h2>{t.going}</h2>}
      </div>
    </div>
    <Missing />
  </section>
}
