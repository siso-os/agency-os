// origin: siso build. The question before somebody signs out while something of theirs is still to be sent.
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@siso-blocks/bos/ui'
import { words } from '../base/words.ts'
import type { Waits } from './kept.ts'
import './left.css'

const useT = words(
  { out: 'Sign out before this is sent?', outLine: 'Changes you made here that are not in the books yet: {n}.', outKeep: 'If they are kept, they lie on this device until you sign in here again, for 30 days at most.', outLoose: 'This device could not keep them: they are lost when you sign out.', stay: 'Stay signed in', keep: 'Sign out and keep them here', giveUp: 'Sign out and throw them away' },
  { out: 'Đăng xuất khi chưa gửi xong?', outLine: 'Thay đổi bạn làm ở đây chưa có trong sổ: {n}.', outKeep: 'Nếu giữ lại, chúng nằm trên máy này đến khi bạn đăng nhập lại ở đây, nhiều nhất 30 ngày.', outLoose: 'Máy này không giữ được: đăng xuất là mất.', stay: 'Ở lại', keep: 'Đăng xuất, giữ lại trên máy này', giveUp: 'Đăng xuất và bỏ đi' },
)

/** They sign out, and something of theirs has not gone yet (`signOut` in kept.ts): what becomes of it is theirs to say. */
export function Leaving({ waits, onSay }: { waits: Waits; onSay: (how?: 'keep' | 'drop') => void }) {
  const t = useT()
  return <Dialog open onOpenChange={(open) => { if (!open) onSay() }}><DialogContent className="ws-left-pick"><DialogTitle>{t.out}</DialogTitle><DialogDescription>{t.outLine.replace('{n}', String(waits.many))} {waits.safe ? t.outKeep : t.outLoose}</DialogDescription>
    <footer><Button onClick={() => onSay()}>{t.stay}</Button>{waits.safe ? <Button variant="outline" onClick={() => onSay('keep')}>{t.keep}</Button> : null}<Button variant="outline" onClick={() => onSay('drop')}>{t.giveUp}</Button></footer>
  </DialogContent></Dialog>
}
