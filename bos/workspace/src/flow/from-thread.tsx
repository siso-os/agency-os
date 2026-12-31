// origin: siso build. Open or jump to a timed Flow case straight from an Inbox conversation, with undo.
import { Route } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Box } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Case, Flow } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to, words } from '../base/words.ts'
import { isOn } from '../own/block.ts'
import { flowsOf, openCase } from './acts.ts'
import { mayOpen, standOf } from './run.ts'

const useT = words(
  {
    open: 'Open a case',
    see: 'Open linked case',
    made: 'Case opened',
    undo: 'Undo',
  },
  {
    open: 'Mở hồ sơ xử lý',
    see: 'Mở hồ sơ đã liên kết',
    made: 'Đã mở hồ sơ xử lý',
    undo: 'Hoàn tác',
  },
)

export const threadCases = (cases: readonly Case[], threadId: string): Case[] =>
  cases.filter((one) => one.on?.of === 'thread' && one.on.id === threadId).sort((a, z) => z.at - a.at)

export const openThreadCase = (box: Box, flow: Flow, threadId: string, title: string): Case =>
  openCase(box, flow, title.trim() || flow.name, { of: 'thread', id: threadId })

export function ThreadCase({ threadId, title, labelled }: { threadId: string; title: string; labelled?: boolean }) {
  const box = useBox(), t = useT(), house = useHouse(), { toast } = useToast()
  const cases = useAll('case')
  useAll('flow')
  if (!isOn(house, 'flow')) return null
  const linked = threadCases(cases, threadId)
  const active = linked.find((one) => standOf(one).state === 'on')
  if (active) {
    return (
      <a className="ws-tool" data-on="" href={to('flow', active.id)} aria-label={t.see} data-tip={t.see + ' · ' + active.name}>
        <Route aria-hidden="true" />{labelled && t.see}
      </a>
    )
  }
  const mine = flowsOf(box).filter((one) => mayOpen(box, one, box.me))
  if (!mine.length) return null
  const start = (flow: Flow, close: () => void) => {
    const made = openThreadCase(box, flow, threadId, title)
    close()
    toast({ type: 'success', title: t.made, action: { label: t.undo, onClick: () => { box.undo() } } })
    go('flow', made.id)
  }
  return (
    <Pop
      label={t.open}
      align="end"
      trigger={
        <button type="button" className="ws-tool" aria-label={t.open} data-tip={t.open}>
          <Route aria-hidden="true" />{labelled && t.open}
        </button>
      }
    >
      {(close) => (
        <PickList
          label={t.open}
          find={mine.length > 7}
          items={mine.map((one) => ({ id: one.id, label: one.name, line: one.line, mark: <Glyph icon={one.icon} size={18} tile /> }))}
          onPick={(id) => { const flow = mine.find((one) => one.id === id); if (flow) start(flow, close) }}
        />
      )}
    </Pop>
  )
}
