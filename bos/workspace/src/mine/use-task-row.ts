import { useState, type MouseEvent } from 'react'
import { useAfter, useUndo } from '@siso-blocks/bos'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Box } from '../base/box.ts'
import type { Row, Table } from '../base/model.ts'
import { hrefOf, rowName } from '../base/links.ts'
import { words } from '../base/words.ts'
import { say } from '../calendar/say.ts'
import { dayAt, isDone } from '../fields/api.ts'
import { complete, reopen } from './completion.ts'
import { targetOf } from './plan.ts'
import { canTick, type Work } from './work.ts'

const useT = words(
  { done: 'Done', undo: 'Undo', next: 'Next', moved: 'This task has changed. Open it to review its status.', failed: 'Couldn’t save', retry: 'Retry' },
  { done: 'Xong', undo: 'Hoàn tác', next: 'Lần tới', moved: 'Việc này đã thay đổi. Mở việc để xem trạng thái.', failed: 'Không lưu được', retry: 'Thử lại' },
)
export type Leave = (back: () => void, next?: string) => void
type Leaving = { next?: string; back: () => void; one: Work; at: number; group: string; until: number }
export function useTaskRows() {
  const box = useBox(), [closing, setClosing] = useState<Leaving[]>([])
  const first = closing[0]
  useAfter(first, first ? Math.max(0, first.until - Date.now()) : 0, () => setClosing(all => all.filter(item => item !== first && item.until > Date.now())))
  const leaving = new Set(closing.map(item => item.one.key))
  const show = (rows: Work[], group = '') => {
    const visible: { one: Work; leaving: boolean; leave: Leave; next?: string; back?: () => void }[] = rows.map((one, at) => ({
      one, leaving: false, leave: (back, next) => setClosing(all => [...all.filter(item => item.one.key !== one.key), { one, at, group, back, next, until: Date.now() + (group ? 2500 : 390) }]),
    }))
    // Each index belongs to the shorter list left by the earlier ticks.
    for (const item of [...closing].reverse()) {
      const { one, at } = item
      if (item.group !== group || rows.some(row => row.key === one.key)) continue
      const target = targetOf(one)
      if (!box.one(target.of, target.item) || (one.table && !isDone(one.table, box.one('row', one.id)!))) continue
      visible.splice(at, 0, { one, leaving: true, leave: () => {}, next: item.next, back: group ? item.back : undefined })
    }
    return visible
  }
  return { show, leaving }
}
export function rowWork(box: Box, table: Table, row: Row): Work {
  return { key: row.id, id: row.id, row, table, of: 'row', title: rowName(box, row.id), href: hrefOf(box, { of: 'row', id: row.id }), where: table.name }
}
export function useReopen() {
  const t = useT(), box = useBox(), { toast } = useToast()
  return async (table: Table, row: Row) => {
    try { if (await reopen(box, table, row)) return } catch { toast({ type: 'error', title: t.failed }); return }
    toast({ title: t.moved })
  }
}

export function useTaskRow(one: Work, quiet?: boolean, leaving?: boolean, leave?: Leave) {
  const box = useBox(), t = useT(), undo = useUndo(), reverse = useReopen(), { dismiss, toast } = useToast()
  const checked = leaving || !!(one.table && one.row && isDone(one.table, one.row))
  const tick = (event?: MouseEvent<HTMLButtonElement>) => {
    if (leaving) return
    if (checked && one.table && one.row) return void reverse(one.table, one.row)
    const row = leave && event?.currentTarget.closest('li'), next = row?.nextElementSibling ?? row?.previousElementSibling
    const action = complete(box, one)
    if (!action) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (row && !reduced) row.style.setProperty('--task-height', row.getBoundingClientRect().height + 'px')
    if (!reduced && event?.detail && matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(9)
    if (row) requestAnimationFrame(() => {
      if (document.activeElement !== document.body && !row.contains(document.activeElement)) return
      const focus = next?.querySelector<HTMLElement>('button:not(:disabled), a') ?? document.querySelector<HTMLElement>('[data-heap=today] h2')
      focus?.focus({ preventScroll: true })
    })
    const title = action.next ? t.next + ' · ' + say(dayAt(action.next), { weekday: 'long', day: 'numeric', month: 'short' }) : one.title
    const id = quiet ? undefined : undo({ done: title, back: () => action.back() ? undefined : t.moved })
    leave?.(() => {
      if (id) dismiss(id)
      if (!action.back()) toast({ title: t.moved })
    }, action.next ? title : undefined)
    const who = box.me
    box.onRefusal(action.step[0]!, () => {
      if (id) dismiss(id)
      if (box.me === who) toast({ type: 'error', title: t.failed, action: { label: t.retry, onClick: () => tick() } })
    })
  }
  return { checked, tick, t, disabled: !!box.still || !canTick(one) }
}
