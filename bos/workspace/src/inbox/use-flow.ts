// origin: workspace. One action line survives the change of conversation. A reply waits for Undo before it can leave.
import { useRef, useState } from 'react'
import { useAfter, useGrace, UNDO_MS, type Waits } from '@siso-blocks/bos'
import { useBox } from '../base/box.ts'
import type { Thread } from '../base/model.ts'
import { go, words } from '../base/words.ts'
import { moveThread, neighbour, sameTurn } from './flow.ts'
import { putLater, type Plan } from './later.ts'
import { heapOf } from './heap.ts'

const useT = words({
  needs: 'Needs you', done: 'Done', mine: 'Reminder set for you', later: 'Put aside for everybody', open: 'Reopened', undo: 'Undo', back: 'Undone', wait: 'Saving…', failed: 'Couldn’t save', offline: 'Waiting for a connection',
  changed: 'Conversation changed. Review it first.', sending: 'Sending shortly', queued: 'Queued for delivery', review: 'Review',
}, {
  needs: 'Cần bạn', done: 'Xong', mine: 'Đã đặt lời nhắc riêng', later: 'Đã để sau cho mọi người', open: 'Đã mở lại', undo: 'Hoàn tác', back: 'Đã hoàn tác', wait: 'Đang lưu…', failed: 'Không lưu được', offline: 'Đang chờ kết nối',
  changed: 'Cuộc trò chuyện đã thay đổi. Hãy xem lại.', sending: 'Sắp gửi', queued: 'Đã xếp hàng gửi', review: 'Xem lại',
})
type Status = { text: string; undo?: () => void; review?: string; sending?: string }
export type QueueSend = (run: (thread: Thread) => boolean, restore: () => void, plan?: Plan) => void

export function useFlow(id: string | undefined, now: number) {
  const box = useBox(), t = useT(), grace = useGrace(), bar = useRef<HTMLDivElement>(null)
  const [status, show] = useState<Status>(), [stopped, stop] = useState(false)
  const serial = useRef(0), previous = useRef<Waits | null>(null), direction = useRef(1)
  useAfter(status && !status.sending && status.text !== t.wait && status, UNDO_MS, () => show(undefined))
  const begin = () => { const token = ++serial.current; previous.current?.go(); previous.current = null; return token }
  const visit = (one?: Thread) => { stop(!one); go('inbox', one?.id) }
  const advance = (one: Thread, list: Thread[]) => {
    if (one.id !== id && id) return
    const next = neighbour(list, one.id, direction.current)
    if (id || document.querySelector('.ws-inbox-talk')?.checkVisibility?.()) visit(next)
  }
  const move = (one: Thread, list: Thread[], until?: number, selected = true, mine = false) => {
    const token = begin(), reverse = moveThread(box, one, until, mine)
    if (!reverse) { show({ text: box.source.line?.since() != null ? t.offline : t.changed }); return }
    const reopen = !until && heapOf(one, now) === 'done'
    if (selected && !reopen) advance(one, list)
    show({ text: t.wait })
    const saved = async (text: string, undo?: () => void) => {
      const result = await box.settled()
      if (serial.current !== token) return
      if (result.state === 'refused') show({ text: t.failed, review: one.id })
      else show({ text: result.state === 'waiting' ? t.offline : text, undo })
    }
    const verb = until ? mine ? t.mine : t.later : reopen ? t.open : t.done
    void saved(verb + ' · ' + one.who.name, () => {
      if (!reverse()) { show({ text: t.changed }); return }
      if (id === one.id) visit(one)
      show({ text: t.wait }); void saved(t.back)
    })
  }
  const send = (one: Thread, list: Thread[]): QueueSend => (run, restore, plan) => {
    const token = begin(), me = box.me
    const undo = () => { if (token === serial.current) { previous.current = null; show({ text: t.back }); visit(one) } }
    const wait = grace({
      title: one.who.name, line: t.sending, at: bar.current ? [bar.current.parentElement ?? bar.current] : [], back: undo,
      go: async () => {
        const current = box.one('thread', one.id)
        const report = (text: string, failed = false) => {
          if (token === serial.current) { previous.current = null; show({ text, review: failed ? one.id : undefined }) }
          return { title: text, ...(failed ? { type: 'warning' as const } : {}) }
        }
        if (box.me !== me || box.still || !sameTurn(one, current) || (plan && plan.until <= Date.now())) return report(t.changed, true)
        let sent = false
        box.quietly(() => {
          sent = run(current)
          if (sent && plan) putLater(box, current, plan)
        })
        if (!sent) return report(t.changed, true)
        const result = await box.settled()
        if (result.state === 'refused') { if (!result.deed) restore(); return report(t.failed, true) }
        return report(result.state === 'waiting' ? t.offline : plan ? plan.mine ? t.mine : t.later : t.queued)
      },
    })
    previous.current = wait
    show({ text: t.sending, sending: one.id, undo: wait.back })
    advance(one, list)
  }
  const step = (one: Thread | undefined, list: Thread[], by: number) => {
    const next = one && neighbour(list, one.id, by)
    if (next) { direction.current = by; visit(next) }
  }
  return { status, bar, t, stopped, move, send, step, reset: () => { stop(false); direction.current = 1 } }
}
