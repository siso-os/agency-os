// Tests opening a timed Flow case directly from an Inbox support thread, linking both ways, and undoing cleanly.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { hrefOf, nameOf } from '../workspace/src/base/links.ts'
import type { Flow, Thread } from '../workspace/src/base/model.ts'
import { openThreadCase, threadCases } from '../workspace/src/flow/from-thread.tsx'
import { writes as flowWrites } from '../workspace/src/flow/server.ts'
import { openTo, pagesOf } from '../workspace/src/roles/pages.ts'
import { FULL } from '../workspace/src/roles/things.ts'
import { isOwner } from '../workspace/src/base/line.ts'
import { same } from '../workspace/src/base/merge.ts'

const NOW = Date.UTC(2026, 11, 27, 10, 0)

function makeBox() {
  const start = bare({ name: 'Agency', lang: 'en', currency: 'GBP', zone: 'UTC' }, { id: 'claire', name: 'Claire Bennett' })
  const flow: Flow = {
    id: 'fl-sla',
    name: 'Client Support SLA',
    icon: 'LifeBuoy:warn',
    order: 1,
    opens: [],
    by: 'claire',
    at: NOW,
    steps: [{ id: 's1', words: 'Triage issue', who: ['claire'], hours: 4, fill: [], returnToLastDoer: false }],
  }
  const thread: Thread = {
    id: 'th-help-1',
    wire: 'web',
    who: { name: 'Samira Ali', handle: 'samira@example.test' },
    state: 'open',
    read: {},
    at: NOW,
    made: NOW,
    since: NOW,
  }
  return new Box(memorySource(), { ...start, flow: [flow], thread: [thread] })
}

describe('Inbox thread to Flow SLA case join', () => {
  it('opens a Flow case linked to an Inbox thread, links back cleanly, passes server write rules, and supports undo', () => {
    const box = makeBox()
    const flow = box.one('flow', 'fl-sla')!
    const me = box.one('person', 'claire')!

    const created = openThreadCase(box, flow, 'th-help-1', 'Samira Ali — Billing export timeout')
    expect(created.on).toEqual({ of: 'thread', id: 'th-help-1' })
    expect(hrefOf(box, created.on)).toBe('#/inbox/th-help-1')
    expect(nameOf(box)(created.on!.of, created.on!.id)).toBe('Samira Ali')
    expect(threadCases(box.all('case'), 'th-help-1').map((c) => c.id)).toEqual([created.id])

    // Server write validation accepts creation and undo deletion before any step is finished.
    const emptyBefore = makeBox()
    expect(flowWrites.case({ me, was: null, now: created, here: emptyBefore, same, isOwner, only: () => true } as never)).toBe(true)
    expect(flowWrites.case({ me, was: created, now: null, here: box, same, isOwner, only: () => true } as never)).toBe(true)

    box.undo()
    expect(threadCases(box.all('case'), 'th-help-1')).toEqual([])
  })

  it('keeps the print/send-link utility page open to non-owner role members', () => {
    const box = makeBox()
    box.put('role', { id: 'r-fin', name: 'Finance', icon: 'Landmark', order: 1, by: 'claire', at: NOW, opens: ['money'], parts: { bills: FULL }, tables: {} })
    box.put('person', { id: 'owen', name: 'Owen Park', role: 'Finance', team: 'Ops', email: 'owen@example.test', access: 'member', roles: ['r-fin'] })
    const pages = pagesOf(box, box.one('person', 'owen'))
    const visible = openTo(pages, [{ id: 'money' }, { id: 'print' }, { id: 'orders' }]).map((m) => m.id)
    expect(visible).toEqual(['money', 'print'])
  })
})
