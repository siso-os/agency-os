// origin: siso build. A letter as whoever gets it will read it, for whoever has to say yes to it first.
import { useBox } from '../base/box.ts'
import type { Letter } from '../base/model.ts'
import { words } from '../base/words.ts'
import { dayWords } from '../fields/values.ts'
import { Pages } from './sheet.tsx'
import { useShown } from './use-print.ts'
import './print.css'

const useT = words({ to: 'To', what: 'Asks them to', sign: 'sign it', read: 'read it', until: 'Until', drawing: 'The paper is being drawn' }, { to: 'Gửi', what: 'Nhờ họ', sign: 'ký', read: 'đọc', until: 'Đến ngày', drawing: 'Đang vẽ tờ giấy' })
export default function LetterSeen({ letter }: { letter: Letter }) {
  const box = useBox(), t = useT(), shown = useShown(letter.hash, async () => [await (await import('./here.ts')).preview(box, letter.sheet)])
  return (
    <div className="ws-print-seen">
      <dl><div><dt>{t.to}</dt><dd>{letter.who}{letter.email ? <small>{letter.email}</small> : null}</dd></div><div><dt>{t.what}</dt><dd>{letter.sign ? t.sign : t.read}</dd></div>{letter.until ? <div><dt>{t.until}</dt><dd>{dayWords(letter.until, true)}</dd></div> : null}</dl>
      {shown ? <Pages pages={shown.pages} urls={shown.urls} name={letter.sheet.title} /> : <div className="ws-print-pages" aria-busy="true" aria-label={t.drawing}><i /></div>}
    </div>
  )
}
