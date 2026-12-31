// origin: siso build
import { expect, it, vi } from 'vitest'
import { bare } from '../bare.ts'
import { Box } from '../base/box.ts'
import type { Air, TeaView } from '../base/model.ts'
import { sampleTea } from './sample-tea.ts'

it('uses addressed messages between sample seats and leaves a real source untouched', async () => {
  const page = Object.assign(new EventTarget(), { BroadcastChannel })
  vi.stubGlobal('window', Object.assign(page, { top: page }))
  const time = vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 30, 12))
  const stops: (() => void)[] = []
  function open(id: string) {
    const data = bare({ zone: 'UTC' }, { id })
    data.person!.push({ ...data.person![0]!, id: id === 'a' ? 'b' : 'a' })
    data.person![0]!.personal = { 'desk.mug': { v: 1, value: id + ' milk' } }
    const box = new Box({ read: async () => ({}), write: async () => {} }, data)
    const source: Air = { say() {}, hear(run) { run([]); return () => {} } }
    expect(sampleTea(box, source)).toBe(source)
    box.demo = true
    const air = sampleTea(box, source)
    let view: TeaView | undefined, changes = 0
    stops.push(air.hear(all => { changes++; view = all.find(one => one.tea)?.tea }))
    return { air, view: () => view, changes: () => changes }
  }
  try {
    const a = open('a'), b = open('b')
    await vi.waitFor(() => expect(Math.min(a.changes(), b.changes())).toBeGreaterThan(1))
    await a.air.brew!('coffee')
    await vi.waitFor(() => expect(b.view()?.drink).toBe('coffee'))
    await b.air.brew!('join', b.view()?.id)
    await vi.waitFor(() => expect(a.view()?.cups?.[1]?.how).toBe('b milk'))
    expect(b.view()?.cups).toBeUndefined()
    await a.air.brew!('ready', a.view()?.id)
    await vi.waitFor(() => expect(b.view()?.ready).toBe(true))
  } finally {
    for (const stop of stops) stop()
    time.mockRestore()
    vi.unstubAllGlobals()
  }
})
