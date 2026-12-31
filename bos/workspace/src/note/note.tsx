import { Lock } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogTitle } from '@siso-blocks/bos/ui'
import { words } from '../base/words.ts'
import { useNote } from './use-note.ts'
import './note.css'

const useT = words(
  { cleared: 'Note cleared', undo: 'Undo', revoked: 'Access changed. Copy your note.', failed: 'Couldn’t save', waiting: 'Waiting to sync', saving: 'Saving', saved: 'Saved', only: 'Only you', retry: 'Retry', open: 'Open', done: 'Done' },
  { cleared: 'Đã xoá nội dung ghi chú', undo: 'Hoàn tác', revoked: 'Quyền đã thay đổi. Hãy sao chép ghi chú.', failed: 'Không lưu được', waiting: 'Chờ đồng bộ', saving: 'Đang lưu', saved: 'Đã lưu', only: 'Chỉ mình bạn', retry: 'Thử lại', open: 'Mở', done: 'Xong' },
)

type Props = { label: string; allowed: boolean; layered: boolean; close(): void }

export default function Note({ label, allowed, layered, close }: Props) {
  const t = useT()
  const { field, composing, timer, busy, status, started, refused, change, flush, finish } = useNote(allowed, layered, close, t)
  return <Dialog open onOpenChange={next => { if (!next) void finish() }}>
    <DialogContent className="ws-private-note" showCloseButton={false} initialFocus={field}>
      <header><DialogTitle>{label}</DialogTitle><span><Lock size={16} aria-hidden="true" />{t.only}</span></header>
      <textarea ref={field} autoFocus aria-label={label} readOnly={!allowed || busy} rows={7}
        onCompositionStart={() => { composing.current = true; clearTimeout(timer.current) }}
        onCompositionEnd={event => { composing.current = false; change(event.currentTarget.value) }}
        onChange={event => change(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || composing.current) { event.stopPropagation(); return }
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void finish() }
        }} />
      <footer>
        <span role="status">{status}</span>
        {allowed && refused ? <Button onClick={flush}>{t.retry}</Button> : <>
          {allowed && started && <Button variant="ghost" disabled={busy} onClick={() => void finish(true)}>{t.open}</Button>}
          <Button disabled={busy} onClick={() => void finish()}>{t.done}</Button>
        </>}
      </footer>
    </DialogContent>
  </Dialog>
}
