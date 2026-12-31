// origin: siso build. A table that is not there yet, as an agent would make it: walk around in it, then say yes or no where you stand.
import type { ReactNode } from 'react'
import { ArrowLeft, Check, X } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { AgentFace } from '../agents/face.tsx'
import { BoxContext, useBox } from '../base/box.ts'
import type { Deed } from '../base/model.ts'
import { go, to, words } from '../base/words.ts'
import { agree, mayAnswer, refuse } from '../hands/answer.ts'
import { foresee } from '../hands/foresee.ts'

const useT = words(
  { back: 'Back to all of it', wants: 'wants to make this', no: 'No', yes: 'Yes', left: 'Nothing was done: too much has changed since it asked.', in: 'It is there now' },
  { back: 'Xem lại tất cả', wants: 'muốn tạo bảng này', no: 'Không', yes: 'Đồng ý', left: 'Chưa làm gì: đã có quá nhiều thay đổi từ lúc hỏi.', in: 'Đã có rồi' },
)
export default function Foreseen({ deed, children }: { deed: Deed; children: ReactNode }) {
  const box = useBox(), t = useT(), { toast } = useToast(), agent = box.one('person', deed.by)
  return (
    <div className="ws-try">
      <BoxContext value={foresee(box, deed)}>{children}</BoxContext>
      <div className="ws-trial" data-asks>
        <a data-up="" href={to('agents', deed.id)} aria-label={t.back} title={t.back}><ArrowLeft aria-hidden="true" /></a>
        <AgentFace person={agent} size={34} /><p><b>{agent?.name}</b><small>{t.wants}</small></p>
        {mayAnswer(box, box.me, deed) ? <><Button variant="outline" onClick={() => { refuse(box, deed); go('agents', deed.id) }}><X aria-hidden="true" />{t.no}</Button><Button onClick={() => { const how = agree(box, deed); return how === 'read' ? go('yes', deed.id) : how === 'moved' ? toast({ title: t.left }) : toast({ type: 'success', title: t.in }) }}><Check aria-hidden="true" />{t.yes}</Button></> : null}
      </div>
    </div>
  )
}
