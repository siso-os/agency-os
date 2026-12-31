// origin: a partner's box over the page, taken over as rules and drawn in our hand.
// Use the browser's modal layer to lock the current workspace during reauthentication.
// Switching users discards the previous view.
import { useState } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { useBox, useMe } from '../base/box.ts'
import { words } from '../base/words.ts'
import { WayIn } from '../settings/way-in.tsx'
import { useLookAgain } from './live.ts'
import './again.css'

const useT = words(
  { title: 'You are signed out', line: 'Come in again. The page stands as you left it, and what you typed is still there.', bare: 'Open your new link in this browser, then come back here.', look: 'I am in again', not: 'Nobody is signed in yet.', link: 'I have a link', other: 'Not {name}? Sign in as yourself: you get a page of your own.' },
  { title: 'Bạn đã bị đăng xuất', line: 'Hãy đăng nhập lại. Trang vẫn như lúc bạn rời đi và những gì đã gõ vẫn còn.', bare: 'Hãy mở liên kết mới trong trình duyệt này rồi quay lại đây.', look: 'Tôi đã vào lại', not: 'Chưa có ai đăng nhập.', link: 'Tôi có liên kết', other: 'Không phải {name}? Hãy đăng nhập bằng tên của bạn: bạn sẽ có trang riêng.' },
)
export default function Again() {
  const t = useT(), { source, me: mine } = useBox(), me = useMe(), [wrong, setWrong] = useState(''), [linked, setLinked] = useState(!source.door?.enter)
  const came = (who: string) => { source.out!.back(who, who === mine); if (who !== mine) { history.replaceState(null, '', '#/home'); location.reload() } }
  const look = (loud = false) => { void source.out!.look().then((who) => { if (who) came(who); else if (loud) setWrong(t.not) }) }
  useLookAgain(() => look())
  return (
    <dialog className="ws-back-in" aria-labelledby="ws-back-in" ref={(one) => { if (one && !one.open) { one.showModal(); one.querySelector<HTMLInputElement>('input[type=password]')?.focus() } }} onCancel={(event) => event.preventDefault()} onClose={(event) => event.currentTarget.showModal()}>
      <section><Face name={me.name} src={me.photo} size={64} /><h2 id="ws-back-in">{t.title}</h2><p>{linked ? t.bare : t.line}</p>
        {linked ? <div>{wrong ? <small role="alert">{wrong}</small> : null}<Button autoFocus onClick={() => look(true)}>{t.look}</Button></div> : <WayIn enter={source.door!.enter} onIn={came} name={me.email}><button type="button" className="ws-quiet" onClick={() => setLinked(true)}>{t.link}</button></WayIn>}
        <small>{t.other.replace('{name}', me.name)}</small>
      </section>
    </dialog>
  )
}
