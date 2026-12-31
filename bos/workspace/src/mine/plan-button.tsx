// uihub: siso:plan-for-today
import { PlanToggle, useUndo } from '@siso-blocks/bos'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox, useMe } from '../base/box.ts'
import { words } from '../base/words.ts'
import { dayKey } from '../fields/api.ts'
import { available, changePlan, pickOf, type Target } from './plan.ts'

const useT = words(
  { plan: 'Plan for today', remove: 'Remove from plan', added: 'Planned for today', removed: 'Removed from plan', failed: 'Couldn’t save', retry: 'Retry', moved: 'This task has changed.' },
  { plan: 'Làm hôm nay', remove: 'Bỏ khỏi kế hoạch', added: 'Đã lên kế hoạch hôm nay', removed: 'Đã bỏ khỏi kế hoạch', failed: 'Không lưu được', retry: 'Thử lại', moved: 'Việc này đã thay đổi.' },
)
export function usePlan(target: Target, title: string, close?: () => void, quiet = false) {
  const box = useBox(), me = useMe(), t = useT(), undo = useUndo(), { toast, dismiss } = useToast(), pick = pickOf(me, target.id)
  if (box.still || !available(box, me.id, target, dayKey(Date.now()))) return null
  const choose = (on: boolean) => {
    const row = document.activeElement?.closest<HTMLElement>('[data-key]'), next = row?.nextElementSibling?.querySelector('a') ?? row?.previousElementSibling?.querySelector('a')
    const result = changePlan(box, target, on, pick, me.id)
    if (!result) { toast({ title: t.moved }); return }
    const change = box.changes.at(-1), id = quiet ? undefined : undo({ done: (on ? t.added : t.removed) + ' · ' + title, back: () => result.back() ? undefined : t.moved })
    if (change) box.onRefusal(change, () => {
      if (id) dismiss(id)
      if (box.me === me.id) toast({ type: 'error', title: t.failed, action: { label: t.retry, onClick: () => choose(on) } })
    })
    if (row) requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return
      const heading = document.querySelector<HTMLElement>('[data-heap="today"] h2')
      ;(next?.isConnected ? next : heading)?.focus({ preventScroll: true })
    })
    close?.()
  }
  return { name: title, label: pick ? t.remove : t.plan, pressed: !!pick, onChange: choose }
}
export function PlanButton({ target, title, label, close, quiet }: { quiet?: boolean; target: Target; title: string; label?: boolean; close?: () => void }) {
  const choice = usePlan(target, title, close, quiet)
  return choice ? <PlanToggle {...choice} showLabel={label} /> : null
}
