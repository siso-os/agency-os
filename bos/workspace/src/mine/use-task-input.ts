// Speech, pasted lines and typing share one draft. The only write is the explicit confirmation.
import { useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useListen, useTimer } from '@siso-blocks/bos'
import { useToast } from '@siso-blocks/bos/ui'
import { useAskWords } from '../ask/say.ts'
import { useHearing } from '../ask/use-hearing.ts'
import { HELD, spaceIsFree, useHoldSpace } from '../ask/use-hold-space.ts'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { words } from '../base/words.ts'
import { addTasks, type MessageOrigin, type SavedTasks } from './add-tasks.ts'
import { messageTasks, readTasks, type Found } from './batch.ts'
import type { Read } from './read.ts'
import { hrefOf, rowName } from '../base/links.ts'
import { dueOf, knownIn, nowIn, tasksTable } from './work.ts'

export const useTaskWords = words({
  empty: 'Add tasks', single1: 'New task', also: 'Also in the message', noDay: 'No date', hold: 'Hold for a task list', list: 'New tasks', listen: 'Listening', stop: 'Stop listening', close: 'Close', line: 'Say, type or paste your tasks', hint: 'Type or paste one task per line',
  privacy: 'Your browser may send audio for transcription. We keep no recording.', allow: 'Allow voice', type: 'Type instead', me: 'Me', choose: 'Which person?', day: 'Day', time: 'Time', who: 'Who', title: 'Task', remove: 'Remove', clear: 'Clear', when: 'Choose a day for the time', add: 'Add {n} tasks', one: 'Add 1 task', added: 'Added {n} tasks', single: 'Added 1 task', undo: 'Undo', undone: 'Undone', waiting: 'Waiting for connection', changed: 'Something changed. Check the tasks again.', reset: 'Edit transcript and reset changes', none: 'There is no table for tasks yet',
}, {
  empty: 'Thêm việc', single1: 'Việc mới', also: 'Còn trong tin nhắn', noDay: 'Chưa có ngày', hold: 'Giữ để thêm nhiều việc', list: 'Việc mới', listen: 'Đang nghe', stop: 'Dừng nghe', close: 'Đóng', line: 'Nói, gõ hoặc dán việc cần làm', hint: 'Gõ hoặc dán mỗi việc một dòng',
  privacy: 'Trình duyệt có thể gửi âm thanh để chuyển thành chữ. Ứng dụng không lưu bản ghi.', allow: 'Cho phép nói', type: 'Nhập bằng chữ', me: 'Tôi', choose: 'Chọn người nào?', day: 'Ngày', time: 'Giờ', who: 'Người', title: 'Việc', remove: 'Bỏ', clear: 'Xoá', when: 'Chọn ngày cho giờ này', add: 'Thêm {n} việc', one: 'Thêm 1 việc', added: 'Đã thêm {n} việc', single: 'Đã thêm 1 việc', undo: 'Hoàn tác', undone: 'Đã hoàn tác', waiting: 'Đang chờ kết nối', changed: 'Đã có thay đổi. Hãy kiểm tra lại các việc.', reset: 'Sửa lời đã nói và đặt lại các thay đổi', none: 'Chưa có bảng nào cho công việc',
})

export type Voice = ReturnType<typeof useHearing>
export type Search = { can: boolean; label: string; on: boolean; tap: () => void }
export type Review = { open: (line: string) => void }

const join = (before: string | null, said: string) => [before, said].filter(Boolean).join('\n')

export function useTaskInput(ref: Ref<Review> | undefined, line: string, search?: Search) {
  const t = useTaskWords(), { lang } = useHouse(), button = useRef<HTMLButtonElement>(null), timer = useTimer(), held = useRef(false)
  const [text, write] = useState<string | null>(null)
  const voice = useHearing(lang === 'vi' ? 'vi' : 'en', said => write(before => join(before, said)), false)
  const { ear, into } = voice
  useImperativeHandle(ref, () => ({ open: write }))
  const close = () => { ear.drop(); ear.hush(); write(null) }
  const start = () => { held.current = true; write(line); void ear.hold(into) }
  const field = (target: EventTarget | null) => target instanceof HTMLInputElement && target === button.current?.closest(search ? '.ws-finder' : '.ws-jot-line')?.querySelector(search ? '[role=combobox]' : 'input')
  useHoldSpace(start, text === null && !search?.on, {
    accepts: target => field(target) && !line || !search && !document.querySelector('.ask, .ws-finder') && spaceIsFree(target),
    release: () => ear.release(true),
  })
  useListen('paste', event => {
    if (!field(event.target) || !(event.target instanceof HTMLInputElement)) return
    const pasted = event.clipboardData?.getData('text/plain')
    if (!pasted || !/[\r\n]/.test(pasted.trim())) return
    event.preventDefault()
    write(line.slice(0, event.target.selectionStart ?? 0) + pasted + line.slice(event.target.selectionEnd ?? line.length))
  }, text === null && !search?.on, true)
  const label = search?.can ? search.label + ' · ' + t.hold : t.hold
  return { button, label, held, start, timer, voice, ear, into, text, write, close, cancel: () => write(join(line, ear.drop())) }
}

export function useReviewTasks(voice: Voice, text: string, write: (text: string) => void, done: (saved: SavedTasks) => void, inline: boolean, origin?: MessageOrigin) {
  const t = useTaskWords(), a = useAskWords(), box = useBox(), house = useHouse(), { toast } = useToast()
  const { ear, into, turn } = voice, hearing = ear.on || ear.state === 'ends', transcript = join(text, ear.words)
  const [now] = useState(() => nowIn(box)), [edits, setEdits] = useState<Read[]>(), [saving, save] = useState(false), [error, fail] = useState('')
  const table = tasksTable(useAll('table')), people = useAll('person').filter(one => !one.left && one.access !== 'guest')
  const [found] = useState(() => origin && messageTasks(text, now, knownIn(box, undefined)))
  const tasks = edits ?? found?.asked ?? readTasks(transcript, now, knownIn(box, undefined)), n = tasks.length
  const more = found ? [...found.asked, ...found.rest].filter(one => !tasks.some(task => (task as Found).nth === one.nth)).sort((a, b) => a.nth - b.nth) : [], take = (one: Found) => setEdits([...tasks, one])
  const change = (index: number, next?: Partial<Read>) => setEdits(next ? tasks.map((one, i) => i === index ? { ...one, ...next } : one) : tasks.filter((_, i) => i !== index))
  const needsDay = tasks.some(one => !one.day && one.time !== undefined)
  const ready = table && !hearing && !saving && n && !needsDay && tasks.every(one => one.title.trim() && !one.which)
  const add = async () => {
    if (!ready) return
    save(true)
    try {
      const saved = await addTasks(box, tasks, t.changed, origin)
      done(saved)
      if (inline) return
      toast({ title: saved.waiting ? t.waiting : n === 1 ? t.single : t.added.replace('{n}', String(n)), duration: 7000, action: { label: t.undo, onClick: () => {
        void saved.undo().then(state => toast({ title: state === 'waiting' ? t.waiting : t.undone }), (reason: Error) => toast({ title: reason.message }))
      } } })
    } catch (reason) { fail((reason as Error).message); save(false) }
  }
  const other: Voice['into'] = into === 'vi' ? 'en' : 'vi', asking = ear.state === 'asks'
  const editText = (next: string) => { if (ear.why) ear.hush(); write(next) }
  return { t, a, me: box.me, house, ear, into, switchLang: () => turn(other), hearing, transcript, edits, setEdits, saving, error, table, people, tasks, n, more, take, change, needsDay, ready, add, other, asking, editText }
}

export function useAddedRows(saved: SavedTasks) {
  const box = useBox()
  return saved.rows.map(row => {
    const table = box.one('table', row.table), field = table && dueOf(table), day = field && row.values[field.id]
    return { id: row.id, href: hrefOf(box, { of: 'row', id: row.id }), title: rowName(box, row.id), day: typeof day === 'string' ? day : undefined }
  })
}
