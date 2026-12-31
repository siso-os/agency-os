// origin: siso build. The line at the head of the tasks, at the foot of a phone: what is typed is a task on Enter, and the next one can
// be typed at once.
import type { Ref } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Row } from '../base/model.ts'
import { go, words } from '../base/words.ts'
import { Jot, useMissed } from '../mine/jot.tsx'
import { useCame, useNarrow } from './use-hand.ts'
import './task-line.css'

const useT = words(
  { line: 'Add a task: Call Mai tomorrow @name #customer', short: 'Call Mai tomorrow @name', stays: 'It stays in the name.', unseen: 'Added. This view does not show it.', open: 'Open' },
  { line: 'Thêm việc: Gọi Mai ngày mai @tên #khách', short: 'Gọi Mai ngày mai @tên', stays: 'Chữ đó vẫn ở trong tên.', unseen: 'Đã thêm. Chế độ xem này không hiện việc đó.', open: 'Mở' },
)
export function TaskLine({ ref, start, rows, came, onCame }: { ref: Ref<HTMLDivElement>; /** What the view asks of its rows. */ start: Row['values']; /** Those in sight. */ rows: Row[]; came?: { id: string }; onCame: (came: { id: string }) => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), missed = useMissed(), narrow = useNarrow()
  useCame(came, (id) => {
    const row = box.one('row', id)
    if (row && !rows.some((one) => one.id === row.id)) toast({ type: 'info', title: t.unseen, action: { label: t.open, onClick: () => go('tables', row.table, 'row', row.id) } })
  })
  return <div ref={ref} className="ws-task-line"><Jot placeholder={narrow ? t.short : t.line} start={start} onDone={(row, said) => { onCame({ id: row.id }); if (said.missed) toast({ type: 'info', title: missed(said.missed), description: t.stays }) }} /></div>
}
