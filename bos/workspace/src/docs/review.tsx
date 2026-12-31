// origin: siso build. The tasks people agreed in a page, looked over before they are made.
import { ListTodo } from 'lucide-react'
import { Button, Checkbox, Dialog, DialogContent, DialogTitle } from '@siso-blocks/bos/ui'
import { Faces } from '../base/parts.tsx'
import { promised, words } from '../base/words.ts'
import { upFirst } from '../calendar/api.ts'
import type { PageEditor } from './blocks.tsx'
import { useAgreed } from './use-agreed.ts'

const useT = words(
  { one: 'Make a task of what you agreed', many: 'Make {n} tasks of what you agreed', title: 'What you agreed', add: 'Add 1 task', adds: 'Add {n} tasks', cancel: 'Cancel', share: 'They go into Tasks, and whoever is named hears about it.', changed: 'The page or your access changed. Look over the list again.' },
  { one: 'Tạo công việc từ điều đã chốt', many: 'Tạo {n} công việc từ những điều đã chốt', title: 'Những điều đã chốt', add: 'Thêm 1 công việc', adds: 'Thêm {n} công việc', cancel: 'Huỷ', share: 'Chúng được thêm vào Công việc và người được giao sẽ nhận thông báo.', changed: 'Trang hoặc quyền của bạn đã thay đổi. Hãy xem lại danh sách.' },
)

export function Review({ editor, canWrite }: { editor: PageEditor; canWrite?: () => boolean }) {
  const t = useT(), { items, chosen, changed, open, close, turn, create } = useAgreed(editor, canWrite), n = chosen?.size ?? 0
  if (!items.length) return null
  return (
    <div className="ws-review-tasks">
      <button type="button" onClick={open}><ListTodo aria-hidden="true" />{items.length === 1 ? t.one : t.many.replace('{n}', String(items.length))}</button>
      <Dialog open={!!chosen} onOpenChange={(on) => { if (!on) close() }}>
        <DialogContent className="ws-agreed">
          <DialogTitle>{t.title}</DialogTitle>
          <ul>{items.map((item) => <li key={item.block}><Checkbox checked={!!chosen?.has(item.block)} onCheckedChange={(on: boolean) => turn(item.block, on)} label={item.title} why={item.day ? upFirst(promised(item.day)) : undefined} /><Faces ids={item.who} size={26} /></li>)}</ul>
          <p role={changed ? 'alert' : undefined}>{changed ? t.changed : t.share}</p>
          <footer><Button variant="ghost" onClick={close}>{t.cancel}</Button><Button disabled={!n} onClick={create}>{n === 1 ? t.add : t.adds.replace('{n}', String(n))}</Button></footer>
        </DialogContent>
      </Dialog>
    </div>
  )
}
