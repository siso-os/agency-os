import { useRef, useState } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import type { Row } from '../base/model.ts'
import { orderOf } from '../fields/api.ts'
import { keepWords, readLine, type Mark, type Read } from './read.ts'
import { jot, knownIn, nowIn, tasksTable } from './work.ts'
import { readTasks } from './batch.ts'
import type { SavedTasks } from './add-tasks.ts'
import type { Review } from './use-task-input.ts'

export function useLiteralDates(line: string, input: { current: HTMLInputElement | HTMLTextAreaElement | null }) {
  const [last, setLast] = useState<{ line: string; marks: Mark[] }>()
  const marks = !last ? [] : last.line === line ? last.marks : keepWords(last.line, line, last.marks)
  if (last && last.line !== line) setLast(marks.length ? { line, marks } : undefined)
  const plain = (mark: Mark) => {
    setLast({ line, marks: [...marks, mark] })
    input.current?.focus({ preventScroll: true })
  }
  return { marks, plain }
}
export type JotProps = { /** It becomes a part of this one. */ inside?: Row; /** The meeting it comes out of. */ from?: string; big?: boolean; onDone?: (row: Row, said: Read) => void; autoFocus?: boolean; placeholder?: string; /** When no day is said. */ day?: string; /** What the list it is written in asks of its rows. */ start?: Row['values'] }
export function useJot({ inside, day, from, start, onDone }: JotProps, unavailable: string) {
  const box = useBox(), { toast } = useToast(), [line, setLine] = useState(''), under = useRef<HTMLDivElement>(null), tables = useAll('table'), rows = useAll('row'), people = useAll('person'), table = (inside && tables.find((one) => one.id === inside.table)) ?? tasksTable(tables)
  const input = useRef<HTMLInputElement>(null), literal = useLiteralDates(line, input)
  const now = nowIn(box), read = (text: string): Read => { const first = readLine(text, now, knownIn(box, table), orderOf([]) === 'mdy', literal.marks), other = inside ? undefined : box.one('table', first.table), said = other ? { ...readLine(text, now, knownIn(box, other), orderOf([]) === 'mdy', literal.marks), table: other.id } : first; return said.day || !day ? said : { ...said, day } }, said = line ? read(line) : null
  const review = useRef<Review>(null), [added, setAdded] = useState<SavedTasks>()
  void rows; void people
  const put = () => {
    if (review.current && !literal.marks.length) {
      const tasks = readTasks(line, now, knownIn(box, undefined)), first = tasks[0]
      const advanced = said?.again || said?.notBefore || said?.until !== undefined || /[#!]/.test(line)
      const different = first && ((first.day ?? day) !== said?.day || first.time !== said?.time || first.title.toLowerCase() !== said?.title.toLowerCase())
      if (tasks.length > 1 || first?.which || first?.who.join() !== said?.who.join() || different && !advanced) return review.current.open(line)
    }
    if (!table) return toast({ title: unavailable }); const row = said && jot(box, said, { inside, from, start }); if (row) { setLine(''); if (onDone) onDone(row, said) } }
  return { line, setLine, under, input, literal, said, review, added, setAdded, put }
}
