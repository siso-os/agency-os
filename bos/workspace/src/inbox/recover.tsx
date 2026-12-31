// origin: workspace. A retry is always a press. If the wire lost the receipt, ask before risking a duplicate.
import { useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Thread, Turn } from '../base/model.ts'
import { words } from '../base/words.ts'
import { isFree } from './threads.ts'
import { failureFor, resolveFailure } from './failed.ts'

const useT = words({
  retry: 'Try again', change: 'Change it', leave: 'Leave it', left: 'Left as is', confirm: 'Send another copy', cancel: 'Cancel', blocked: 'Couldn’t save. Check the conversation and connection.',
}, {
  retry: 'Thử lại', change: 'Sửa tin', leave: 'Bỏ qua', left: 'Đã bỏ qua', confirm: 'Gửi thêm một bản', cancel: 'Huỷ', blocked: 'Không lưu được. Kiểm tra cuộc trò chuyện và kết nối.',
})
export function Recover({ turn, thread, change }: { turn: Turn; thread: Thread; change: () => void }) {
  const box = useBox(), t = useT()
  const [confirm, ask] = useState(false), [blocked, warn] = useState(false)
  if (turn.leftBy) return <span>{t.left}</span>
  if (!failureFor(box, turn) || box.still) return null
  const act = (action: 'leave' | 'retry') => {
    if (action === 'retry' && turn.error === 'unsure' && !confirm) { ask(true); return }
    ask(false)
    if (!resolveFailure(box, turn, action, confirm)) { warn(true); return }
    void box.settled().then(result => warn(result.state === 'refused'))
  }
  return <span className="ws-recover">
    {blocked ? <span role="alert">{t.blocked}</span> : null}
    {(turn.ready ? !thread.stop : isFree(thread)) ? <button type="button" onClick={() => act('retry')}>{confirm ? t.confirm : t.retry}</button> : null}
    {confirm ? <button type="button" onClick={() => ask(false)}>{t.cancel}</button> : <>
      <button type="button" onClick={change}>{t.change}</button>
      <button type="button" onClick={() => act('leave')}>{t.leave}</button>
    </>}
  </span>
}
