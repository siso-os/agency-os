// origin: siso build. What the server would not take when its form was gone already: what it was, when, and why not. It is put right from here, tried again, or thrown away with a second look.
import { useState } from 'react'
import { Button, buttonVariants } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { when, words } from '../base/words.ts'
import { draftIn, moneyIn, type KeptStep } from './kept.ts'
import { typedIn } from './left-said.ts'
import { unsentOf } from './left-store.ts'

const useT = words(
  { typed: 'Typed {when}', draft: 'Open as a draft', open: 'Open it', again: 'Try again', drop: 'Throw away', sure: 'Throw away for good?', yours: 'Yours', now: 'As it stands', gone: 'Not there any more', thing: 'Something', money: 'A draft has no payment in it: write the money down again once the order is confirmed.' },
  { typed: 'Nhập lúc {when}', draft: 'Mở thành bản nháp', open: 'Mở ra', again: 'Thử lại', drop: 'Bỏ đi', sure: 'Bỏ hẳn?', yours: 'Của bạn', now: 'Hiện tại', gone: 'Không còn nữa', thing: 'Một mục', money: 'Bản nháp không kèm khoản đã trả: hãy ghi lại tiền sau khi xác nhận đơn.' },
)

export function Refused({ one, onDone, onGo }: { one: KeptStep; onDone: (run: Promise<void> | undefined) => void; /** They go to it: the list is put away. */ onGo: () => void }) {
  const box = useBox(), t = useT(), [sure, setSure] = useState(false), { things, href, paper, lost } = typedIn(box, one, t.thing), draft = !!draftIn(box, one), unsent = unsentOf(box)
  return <li data-refused=""><small>{t.typed.replace('{when}', when(one.typed ?? one.at))}</small><p role="alert">{one.why}</p>
    {things.map((said, n) => <div key={n}><b>{said.title}</b>{said.parts.length ? <dl>{said.parts.map((part, at) => <div key={at} data-yours=""><dt>{part.name || t.yours}</dt><dd>{part.yours}{said.fresh || said.gone ? null : <small>{t.now}: {part.now}</small>}</dd></div>)}</dl> : null}{said.gone ? <small>{t.gone}</small> : null}</div>)}
    {draft && moneyIn(one.step) ? <small>{t.money}</small> : null}
    <footer>
      {draft ? <Button onClick={() => { onDone(unsent?.asDraft(one.key).then(() => { location.hash = paper })) }}>{t.draft}</Button> : href ? <a className={buttonVariants()} href={href} onClick={onGo}>{t.open}</a> : null}
      {lost ? null : <Button variant="outline" onClick={() => onDone(unsent?.mine(one.key))}>{t.again}</Button>}
      <Button variant={sure ? 'destructive' : 'ghost'} onClick={() => { if (sure) onDone(unsent?.away(one.key)); else setSure(true) }}>{sure ? t.sure : t.drop}</Button>
    </footer>
  </li>
}
