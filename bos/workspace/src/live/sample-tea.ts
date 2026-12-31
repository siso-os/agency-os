// origin: siso build. Only the sample company uses tabs instead of the server. Orders go directly to the maker.
import type { Box } from '../base/box.ts'
import type { Air, Place, Spot, TeaView } from '../base/model.ts'
import { teaRounds } from '../server/tea.ts'
import { same } from '../base/merge.ts'
import { sampleTabs } from './sample-tabs.ts'

type Letter = { join: number; how: string } | { view?: TeaView }
export function sampleTea(box: Box, source: Air): Air {
  if (!box.demo || typeof window === 'undefined') return source
  const me = box.me, spots = new Map<string, Spot>(), orders = new Map<string, string>()
  const kettle = teaRounds(box, spots, () => true)
  const tabs = sampleTabs<Letter>(box, 'tea', refresh, receive)
  let mine: Place = { path: '' }, cast: Spot[] = [], incoming: TeaView | undefined
  let show: ((all: Spot[]) => void) | undefined, timer: ReturnType<typeof setTimeout> | undefined
  let sent = new Map<string, TeaView>()
  function present(now: number) {
    spots.clear()
    spots.set(me, { ...mine, who: me, tab: me, at: now })
    for (const {who, busy, tab} of tabs.visitors.values()) {
      spots.set(tab, { who, tab, path: '', at: now, call: busy ? { room: 'busy', at: now } : undefined })
    }
  }
  function receive(from: string, letter: Letter) {
    const now = Date.now()
    present(now)
    if ('join' in letter) {
      if (kettle.act(from, { action: 'join', id: letter.join }, now)) orders.set(from, letter.how)
    } else if (!sent.has(me) && (!incoming || from === incoming.host) && (!letter.view || letter.view.host === from)) {
      incoming = letter.view
    }
    refresh()
  }
  function refresh() {
    if (!show) return
    const now = Date.now()
    present(now)
    const { result, next } = kettle.views(now)
    for (const other of tabs.people()) {
      const view = result.get(other)
      if (!same(view, sent.get(other))) tabs.send(other, { view })
    }
    sent = result
    const local = result.get(me)
    if (!local || local.ready) orders.clear()
    if (local?.cups) for (const cup of local.cups) cup.how = orders.get(cup.who) ?? cup.how
    if (incoming) {
      const available = kettle.present(now)
      if (incoming.until <= now || !available.has(me) || available.get(me) !== available.get(incoming.host)) incoming = undefined
    }
    const tea = local ?? incoming
    clearTimeout(timer)
    const due = incoming ? Math.min(incoming.until, (Math.floor(now / 60000) + 1) * 60000) : next
    if (Number.isFinite(due)) timer = setTimeout(refresh, Math.max(1, due - now))
    show(tea ? [...cast, { who: me, tab: '', path: '', at: tea.id, tea }] : cast)
  }
  return {
    ...source,
    async brew(action, id) {
      const now = Date.now()
      present(now)
      if (incoming) {
        if (action !== 'join' || id !== incoming.id || incoming.ready || incoming.until <= now) return false
        tabs.send(incoming.host, { join: incoming.id, how: box.one('person', me)?.personal?.['desk.mug']?.value ?? '' })
        return true
      }
      const accepted = kettle.act(me, { action, id }, now)
      refresh()
      return accepted
    },
    say(place) { mine = place; tabs.call(!!place.call); source.say(place) },
    hear(run) {
      show = run
      const stop = source.hear(all => { cast = all; refresh() })
      return () => { show = undefined; clearTimeout(timer); tabs.close(); stop() }
    },
  }
}
