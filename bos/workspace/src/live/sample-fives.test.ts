// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import type { Air, Spot } from '../base/model.ts'
import { bare } from '../bare.ts'
import { sampleFives } from './sample-fives.ts'
import { sampleTabs } from './sample-tabs.ts'

// Delivery is asynchronous, just as for two pages in one browser.
class Channel {
  static open = new Set<Channel>()
  onmessage?: (event: {data: unknown}) => void
  readonly name: string
  constructor(name: string) {
    this.name = name
    Channel.open.add(this)
  }
  postMessage(data: unknown) {
    for (const other of Channel.open) if (other !== this && other.name === this.name)
      queueMicrotask(() => { if (Channel.open.has(other)) other.onmessage?.({ data }) })
  }
  close() { Channel.open.delete(this) }
}
const close: (() => void)[] = []
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-30T12:00:00Z'))
  vi.stubGlobal('BroadcastChannel', Channel)
})
afterEach(() => {
  for (const stop of close.splice(0)) stop()
  expect(Channel.open.size).toBe(0)
  vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals()
  document.body.replaceChildren()
})
function business(me: string, demo = true) {
  const start = bare({name:'Example'}, {id:'ines',name:'Ines'})
  const box = new Box(memorySource(), {...start, person: ['ines','tom','hana'].map(id =>
    ({...start.person![0]!, id, name:id, zone:'UTC'}))})
  box.me = me; box.demo = demo
  return box
}
function visit(me: string) {
  const box = business(me)
  let seen: Spot[] = []
  const air = sampleFives(box, { say() {}, hear(run) {
    run([{who:'hana', tab:'sample', path:'home', at:Date.now()}])
    return () => {}
  } })
  close.push(air.hear(all => { seen = all }))
  return { air, hand: (who: string) => seen.find(one => one.who === who)?.five }
}
it('does not add a channel or an answer to a real business', () => {
  const source: Air = { say() {}, hear: () => () => {} }
  expect(sampleFives(business('ines',false), source)).toBe(source)
  expect(Channel.open.size).toBe(0)
})
it('a sample colleague answers in 1.4 seconds and the server cooldown still applies', async () => {
  const { air, hand } = visit('ines')
  air.five!('hana')
  expect(hand('hana')?.from).toBe('ines')
  await vi.advanceTimersByTimeAsync(1399)
  expect(hand('hana')?.hit).toBeUndefined()
  await vi.advanceTimersByTimeAsync(1)
  expect(hand('hana')?.hit).toBe(Date.now()+220)
  await vi.advanceTimersByTimeAsync(1600)
  air.five!('hana')
  expect(hand('hana')).toBeUndefined()
})
it('a real tab displaces the sample actor, and only its reply stamps both clocks', async () => {
  const a = visit('ines'), b = visit('hana')
  await vi.advanceTimersByTimeAsync(1)
  a.air.five!('hana')
  await vi.advanceTimersByTimeAsync(2100)
  const at = b.hand('ines')!.at
  expect(b.hand('ines')).toEqual(a.hand('hana'))
  expect(b.hand('ines')?.hit).toBeUndefined()
  b.air.five!('ines',at)
  await vi.advanceTimersByTimeAsync(1)
  expect(a.hand('hana')!.hit).toBe(at+2100+220)
  expect(b.hand('ines')).toEqual(a.hand('hana'))
})
it('respects a call in a second tab and quiet hours for real pairs', async () => {
  const a = visit('ines'), b = visit('tom')
  b.air.say({path:'home',call:{room:'everyone',at:1}})
  await vi.advanceTimersByTimeAsync(1)
  a.air.five!('tom')
  await vi.advanceTimersByTimeAsync(10)
  expect(b.hand('ines')).toBeUndefined()
  b.air.say({path:'home'})
  await vi.advanceTimersByTimeAsync(10)
  vi.setSystemTime(new Date('2026-12-30T23:00:00Z'))
  a.air.five!('tom')
  await vi.advanceTimersByTimeAsync(10)
  expect(b.hand('ines')).toBeUndefined()
})
it.each([false,true])('an occasional offer comes at most once and skips typing (%s)',async typing => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const a = visit('ines')
  if (typing) {
    const field = document.createElement('textarea')
    document.body.append(field); field.focus()
  }
  await vi.advanceTimersByTimeAsync(35000)
  expect(a.hand('hana')?.from).toBe(typing ? undefined : 'hana')
  await vi.advanceTimersByTimeAsync(70000)
  expect(a.hand('hana')).toBeUndefined()
})
it('addresses a sample delivery only to the chosen person', async () => {
  const watchers = [vi.fn(),vi.fn(),vi.fn()]
  const tabs = ['ines','tom','hana'].map((id,i)=>sampleTabs<string>(business(id),'tea',()=>{},watchers[i]!))
  close.push(...tabs.map(tab=>tab.close))
  await vi.advanceTimersByTimeAsync(1)
  expect(tabs[0]!.people().sort()).toEqual(['hana','tom'])
  tabs[0]!.send('tom','ready')
  await vi.advanceTimersByTimeAsync(1)
  expect(watchers[1]).toHaveBeenCalledWith('ines','ready')
  expect(watchers[2]).not.toHaveBeenCalled()
})
