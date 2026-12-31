// origin: siso build. "Something is not right", said from wherever you are: one line and, if you like, a picture of it. Where you are is known.
import { useRef, useState } from 'react'
import { ImagePlus, SendHorizontal, X } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { Moment } from '../base/art.tsx'
import { useAll, useBox } from '../base/box.ts'
import { called } from '../base/called.ts'
import { readPicture } from '../base/parts.tsx'
import { words } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { submitReport } from './snags.ts'
import './snags.css'

const useT = words(
  { what: 'What is not right, or what idea do you have?', hint: 'I pressed Save and the date jumped back to Monday', on: 'On', shot: 'Add a picture', away: 'Take the picture away', send: 'Tell', thanks: 'has it now. You will hear what came of it.', kept: 'Written down under Problems.', bad: 'That file is not a picture.', limit: 'You reached today’s 30-report limit. Try again tomorrow.' },
  { what: 'Có gì chưa đúng, hoặc bạn có góp ý gì?', hint: 'Tôi bấm Lưu nhưng ngày lại nhảy về thứ Hai', on: 'Ở', shot: 'Thêm ảnh', away: 'Bỏ ảnh', send: 'Gửi', thanks: 'đã nhận. Bạn sẽ được báo kết quả.', kept: 'Đã ghi vào bàn góp ý & sự cố.', bad: 'Tệp này không phải là ảnh.', limit: 'Bạn đã đạt giới hạn 30 góp ý trong 24 giờ. Hãy thử lại sau.' },
)
export function Say({ title, onDone }: { /** What the page is called. */ title?: string; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = useAll('person'), [shot, setShot] = useState<string>(), [text, setText] = useState(''), page = useRef(location.hash)
  const read = (file?: File | null) => { if (file) readPicture(file, 1200).then(setShot, () => toast({ type: 'error', title: t.bad })) }
  const send = () => { if (!text.trim()) return; const res = submitReport(box, { words: text.trim(), page: page.current, title, shot }); if (!res.ok) { toast({ type: 'error', title: t.limit }); return } const owner = people.find((one) => isOwner(one) && one.id !== box.me); toast({ type: 'success', icon: <Moment name="sent" size={28} />, title: owner && !isOwner(box.one('person', box.me)) ? `${called(owner)} ${t.thanks}` : t.kept }); onDone() }
  return (
    <form className="ws-snag-say" onSubmit={(event) => { event.preventDefault(); send() }} onPaste={(event) => { const file = [...event.clipboardData.files].find((one) => one.type.startsWith('image/')); if (file) { event.preventDefault(); read(file) } }}>
      <h2>{t.what}</h2>
      <textarea autoFocus rows={3} value={text} placeholder={t.hint} aria-label={t.what} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) send() }} />
      {shot ? <figure><img src={shot} alt="" /><button type="button" aria-label={t.away} title={t.away} onClick={() => setShot(undefined)}><X aria-hidden="true" /></button></figure> : null}
      <footer>{title ? <span>{t.on} <b>{title}</b></span> : <span />}<label className="ws-quiet"><ImagePlus aria-hidden="true" /><span>{t.shot}</span><input type="file" accept="image/*" className="sr-only" onChange={(event) => { read(event.target.files?.[0]); event.target.value = '' }} /></label><Button type="submit" disabled={!text.trim()}><SendHorizontal aria-hidden="true" />{t.send}</Button></footer>
    </form>
  )
}
