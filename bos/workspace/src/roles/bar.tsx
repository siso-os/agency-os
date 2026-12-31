// origin: siso build. Over a page that is seen through somebody else's eyes: whose, that nothing can be changed, and the way back. And over
// one that only a few see at first: who does, and the way to show it to more.
import { useState, type ReactNode } from 'react'
import { ArrowLeft, Eye, UsersRound } from 'lucide-react'
import { useBox, useHouse } from '../base/box.ts'
import { words } from '../base/words.ts'
import { backToMe, type As } from './as.ts'
import { ShowTo } from './first.tsx'
import { firstWords, shownTo } from './first.ts'
import { ViewAsPicker } from './picker.tsx'
import './roles.css'

const useT = words({ as: 'You see it as', only: 'You can look, not change. Private messages stay private.', tried: 'Nothing is changed while you look. Go back to change it.', back: 'Back to me', pick: 'Switch', all: 'Show everybody' }, { as: 'Bạn đang xem như', only: 'Chỉ xem, không sửa được. Tin nhắn riêng vẫn được giữ kín.', tried: 'Không sửa được gì khi đang xem. Hãy quay lại để sửa.', back: 'Trở về là tôi', pick: 'Đổi', all: 'Cho mọi người xem' })
const Bar = ({ says, line, tried, children }: { says: string; line: string; tried?: number; children: ReactNode }) => <div className="ws-as"><Eye aria-hidden="true" /><p role="status"><b>{says}</b><span key={tried} data-tried={tried || undefined}>{line}</span></p><nav>{children}</nav></div>
export default function AsBar({ as, page }: { as?: As | null; /** The module that only a few see. */ page?: { id: string; label: string } }) {
  const t = useT(), box = useBox(), { lang, trial } = useHouse(), [picking, setPicking] = useState(false)
  if (as) return <>
    <Bar says={`${t.as} ${as.name}`} line={as.tries ? t.tried : t.only} tried={as.tries}>
      <button type="button" data-quiet="" onClick={() => setPicking(true)}><UsersRound aria-hidden="true" />{t.pick}</button>
      <button type="button" onClick={() => void backToMe()}><ArrowLeft aria-hidden="true" />{t.back}</button>
    </Bar>
    {picking ? <ViewAsPicker open={picking} onOpenChange={setPicking} live={as.live} as={as} /> : null}
  </>
  if (!page) return null
  const { who, line } = firstWords(box, trial?.[page.id] ?? [], lang)
  return <Bar says={who} line={line}><ShowTo id={page.id} trigger={<button type="button" data-quiet=""><UsersRound aria-hidden="true" />{lang === 'vi' ? 'Ai xem' : 'Who sees it'}</button>} /><button type="button" onClick={() => shownTo(box, page.id, null)}>{t.all}</button></Bar>
}
