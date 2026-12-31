// origin: siso build. What a page that is gone had not sent: said once when it went through now, and shown for as long as somebody has to say which of
// two changes counts. Nothing they wrote is thrown away without them.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { CloudUpload } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { when, words } from '../base/words.ts'
import type { KeptStep } from './kept.ts'
import { latest, saidOf } from './left-said.ts'
import { hearLeft, leftNow, unsentOf } from './left-store.ts'
import { Foot } from './foot.tsx'
import { Refused } from './refused.tsx'
export { setUnsent } from './left-store.ts'

const useT = words(
  { back: 'What you changed without a connection is sent now: {n}.', bar: 'Your changes from {when} are not in yet: somebody changed the same meanwhile.', look: 'Look', title: 'Which one counts?', line: 'You changed this without a connection. Since then somebody else changed the same.', yours: 'Yours', now: 'As it stands', gone: 'Not there any more', mine: 'Mine counts', drop: 'Leave it as it stands', thing: 'Something', noBar: 'Not taken over: {n}. It is not in the books.', no: 'Not taken over', noLine: 'This is not in the books: put it right, try again or throw it away.' },
  { back: 'Đã gửi những thay đổi bạn làm khi mất kết nối: {n}.', bar: 'Thay đổi của bạn lúc {when} chưa được lưu: trong lúc đó có người đã sửa cùng chỗ.', look: 'Xem', title: 'Bản nào được giữ?', line: 'Bạn đã sửa mục này khi mất kết nối. Sau đó có người khác sửa cùng chỗ.', yours: 'Của bạn', now: 'Hiện tại', gone: 'Không còn nữa', mine: 'Giữ bản của tôi', drop: 'Giữ bản hiện tại', thing: 'Một mục', noBar: 'Chưa được ghi nhận: {n}. Chưa có trong sổ.', no: 'Chưa được ghi nhận', noLine: 'Mục này chưa có trong sổ: hãy sửa lại, thử lại hoặc bỏ đi.' },
)

export default function LeftBehind({ loose }: { loose?: string }) {
  const box = useBox(), t = useT(), { toast } = useToast(), left = useSyncExternalStore(hearLeft, () => leftNow(box)), [open, setOpen] = useState(false), one: KeptStep | undefined = left.moved[0], many = left.moved.length + left.refused.length
  useEffect(() => { if (!left.back) return; toast({ type: 'success', title: t.back.replace('{n}', String(left.back)) }); unsentOf(box)?.seen() }, [left.back])
  if (!many) return <Foot loose={loose} />
  const done = (run: Promise<void> | undefined) => { void run?.then(() => { const { moved, refused } = leftNow(box); if (!moved.length && !refused.length) setOpen(false) }) }, shut = () => setOpen(false)
  return <>
    <Foot loose={loose}><aside className="ws-left" role="status" data-left={many}><CloudUpload aria-hidden="true" /><p>{one ? t.bar.replace('{when}', when(one.typed ?? one.at)) : t.noBar.replace('{n}', String(left.refused.length))}</p><Button size="sm" onClick={() => setOpen(true)}>{t.look}</Button></aside></Foot>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="ws-left-pick"><DialogTitle>{one ? t.title : t.no}</DialogTitle><DialogDescription>{one ? t.line : t.noLine}</DialogDescription>
      {one ? <Moved one={one} onDone={done} onGo={shut} /> : null}
      {one && left.refused.length ? <h3>{t.no}</h3> : null}
      {left.refused.length ? <ul>{left.refused.map((no) => <Refused key={no.key} one={no} onDone={done} onGo={shut} />)}</ul> : null}
    </DialogContent></Dialog>
  </>
}

/** Somebody has changed the same since: which of the two counts. */
function Moved({ one, onDone, onGo }: { one: KeptStep; onDone: (run: Promise<void> | undefined) => void; onGo: () => void }) {
  const box = useBox(), t = useT()
  // Thrown away since: there is nothing left that theirs could be laid over.
  const lost = one.step.every((change) => !box.one(change.of, change.item))
  return <>
    <ul>{latest(one.step).map((change) => { const said = saidOf(box, change, t.thing); return <li key={change.id}><b>{said.href ? <a href={said.href} onClick={onGo}>{said.title}</a> : said.title}</b>{said.parts.map((part, n) => <dl key={n}>{part.name ? <div><dt>{part.name}</dt></div> : null}<div data-yours=""><dt>{t.yours}</dt><dd>{part.yours}</dd></div><div><dt>{t.now}</dt><dd>{part.now}</dd></div></dl>)}{said.gone ? <small>{t.gone}</small> : null}</li> })}</ul>
    <footer>{lost ? null : <Button onClick={() => onDone(unsentOf(box)?.mine(one.key))}>{t.mine}</Button>}<Button variant="outline" onClick={() => onDone(unsentOf(box)?.away(one.key))}>{t.drop}</Button></footer>
  </>
}
