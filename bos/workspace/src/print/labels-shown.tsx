// origin: siso build. The sheets of labels as they will come out, with the edge of each label where the knife went.
import { useMemo } from 'react'
import { TriangleAlert } from 'lucide-react'
import { words } from '../base/words.ts'
import { faces } from './ttf.ts'
import { layLabels, type How, type Label, type Stuff } from './labels.ts'
import { Pages } from './sheet.tsx'
import { useLetters } from './use-print.ts'

const useT = words(
  { bare: 'The code does not fit on {n} of them. A larger label, or a shorter code.', cut: 'The name is too long for {n} of them and is cut short.', lost: 'The letters {letters} are not in the font. A question mark stands in their place.', more: 'The first {n} sheets. All of them are in the file.', some: 'The first {n}. All of them are in the file.' },
  { bare: 'Mã không vừa trên {n} nhãn. Hãy chọn nhãn lớn hơn hoặc mã ngắn hơn.', cut: 'Tên quá dài trên {n} nhãn nên bị cắt bớt.', lost: 'Phông chữ không có các chữ {letters}. Dấu hỏi được in thay vào đó.', more: '{n} tờ đầu. Tệp có đủ tất cả.', some: '{n} nhãn đầu. Tệp có đủ tất cả.' },
)
const SHOWN = 6, NONE: ReadonlyMap<string, string> = new Map()
export default function LabelsShown({ labels, stuff, how, name }: { labels: Label[]; stuff: Stuff; how: How; name: string }) {
  const t = useT(), some = stuff.on === 'roll' ? SHOWN * 2 : SHOWN, laid = useMemo(() => layLabels(labels, stuff, faces, { ...how, edges: stuff.on !== 'roll', shown: some }), [labels, stuff, how.look, how.from, some])
  useLetters()
  return (
    <>
      {laid.bare.length ? <p className="ws-print-note" data-bad=""><TriangleAlert aria-hidden="true" />{t.bare.replace('{n}', String(laid.bare.length))}</p> : null}
      {laid.cut.length ? <p className="ws-print-note" data-bad=""><TriangleAlert aria-hidden="true" />{t.cut.replace('{n}', String(laid.cut.length))}</p> : null}
      {laid.lost.length ? <p className="ws-print-note" data-bad=""><TriangleAlert aria-hidden="true" />{t.lost.replace('{letters}', laid.lost.slice(0, 12).join(' '))}</p> : null}
      <div data-roll={stuff.on === 'roll' ? '' : undefined}><Pages pages={laid.pages} urls={NONE} name={name} /></div>
      {laid.many > some ? <p className="ws-print-note">{(stuff.on === 'roll' ? t.some : t.more).replace('{n}', String(some))}</p> : null}
    </>
  )
}
