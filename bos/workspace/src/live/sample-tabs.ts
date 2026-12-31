// origin: siso build. Only the made-up company uses this channel. No messages or presence are stored.
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'

type Visitor = { tab: string; who: string; busy: boolean }
type Wire<T> = Visitor & ({ kind: 'hello' | 'here' | 'bye' } | { kind: 'ask' | 'share'; event: T })

/** One tab orders simultaneous actions. Every tab hears the same sequence, even the sender. */
export function sampleTabs<T>(box: Box, topic: string, changed: () => void, receive: (from: string, event: T) => void) {
  const me = box.me, tab = Date.now() + '-' + newId()
  const visitors = new Map<string, Visitor & { seen: number }>()
  const name = JSON.stringify(['agency-sample', topic, box.one('house', 'house')?.name])
  const channel = box.demo && typeof window !== 'undefined' && window.top === window && typeof window.BroadcastChannel === 'function'
    ? new BroadcastChannel(name) : undefined
  const inbox = channel && new BroadcastChannel(name + ':' + me)
  const people = () => [...new Set([...visitors.values()].map(one => one.who).filter(id => id !== me))]
  if (inbox) inbox.onmessage = ({data}) => {
    if (people().includes(data?.from)) receive(data.from, data.event)
  }
  let busy = false
  const first = () => [...visitors.keys(), tab].sort()[0] === tab
  const send = (kind: 'hello' | 'here' | 'bye') => channel?.postMessage({ tab, who: me, busy, kind })
  function share(event: T) {
    const lead = first()
    channel?.postMessage({ tab, who: me, busy, kind: lead ? 'share' : 'ask', event })
    if (lead) receive(me, event)
  }
  function drop(id: string) {
    if (visitors.delete(id)) changed()
  }
  const leave = () => send('bye')
  const hello = () => send('hello')
  const pulse = () => {
    for (const [id, one] of visitors) if (Date.now() - one.seen > 90_000) drop(id)
    send('here')
  }
  let timer: ReturnType<typeof setInterval> | undefined
  if (channel) {
    channel.onmessage = ({ data }: MessageEvent<Wire<T>>) => {
      if (!data || !box.one('person', data.who)) return
      if (data.kind === 'bye') return drop(data.tab)
      const prev = visitors.get(data.tab)
      visitors.set(data.tab, { tab: data.tab, who: data.who, busy: data.busy, seen: Date.now() })
      if (!prev || prev.busy !== data.busy) changed()
      if (data.kind === 'hello') send('here')
      if (data.kind === 'ask' && first()) share(data.event)
      if (data.kind === 'share') receive(data.who, data.event)
    }
    hello()
    timer = setInterval(pulse, 20_000)
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', hello)
  }
  return {
    visitors, share, people,
    send(to: string, event: T) {
      if (!channel || !people().includes(to)) return
      const out = new BroadcastChannel(name + ':' + to)
      out.postMessage({from: me, event})
      out.close()
    },
    call(on: boolean) { if (on !== busy) { busy = on; send('here'); changed() } },
    close() {
      if (!channel) return
      clearInterval(timer)
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', hello)
      leave()
      inbox?.close()
      channel.close()
    },
  }
}
