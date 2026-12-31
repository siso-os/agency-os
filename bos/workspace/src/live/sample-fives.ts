// origin: siso build. Person-to-person answers take precedence over the sample cast.
import type { Box } from '../base/box.ts'
import type { Air, Place, Spot } from '../base/model.ts'
import { evaluateQuietHours } from '../bell/quiet.ts'
import { fives } from '../server/fives.ts'
import { sampleTabs } from './sample-tabs.ts'

type Hand = { from: string; to: string; at: number; reply?: number }

/** Decorate the showroom source only. The live server never starts a cast or a reply timer. */
export function sampleFives(box: Box, cast: Air): Air {
  if (!box.demo || typeof window === 'undefined') return cast
  const me = box.me, hands = fives()
  let spots: Spot[] = [], mine: Place = { path: '' }
  let show: ((all: Spot[]) => void) | undefined
  let expiry: ReturnType<typeof setTimeout> | undefined, answer: typeof expiry, surprise: typeof expiry
  const tabs = sampleTabs<Hand>(box, 'five', refresh, (_, event) => receive(event))
  const visitors = () => [...tabs.visitors.values()].filter(one => one.who !== me)
  const human = (id: string) => id === me || visitors().some(one => one.who === id)
  function available(id: string) {
    const person = box.one('person', id)
    if (!person || person.left || person.agent || person.access === 'guest') return false
    if (id === me) return !mine.call
    const others = visitors().filter(one => one.who === id)
    return others.length ? !others.some(one => one.busy) : spots.some(one => one.who === id && !one.call)
  }
  function quiet(id: string) {
    return evaluateQuietHours(Date.now(), { person: box.one('person', id), house: box.one('house', 'house') }).quiet
  }
  function refresh() {
    if (!show) return
    const now = Date.now(), next = hands.trim(now, available)
    clearTimeout(expiry)
    if (Number.isFinite(next)) expiry = setTimeout(refresh, Math.max(1, next - now))
    const all = new Map(spots.map(one => [one.who, one]))
    for (const {who, tab} of visitors()) all.set(who, {who, tab, path: '', at: now})
    show([...all.values()].map(one => hands.show(me, one)))
  }
  function receive({from, to, reply, at}: Hand) {
    if (!show || !available(from) || !available(to)) return
    hands.trim(Date.now(), available)
    hands.ask(from, to, reply, at)
    refresh()
  }
  function five(to: string, reply?: number) {
    if (!show || !available(me) || !available(to)) return
    const at = Date.now()
    if (human(to)) {
      if (!quiet(me) && !quiet(to)) tabs.share({from: me, to, reply, at})
      return
    }
    // A deliberate tap on a sample actor also works when the demo is opened at night.
    receive({from: me, to, reply, at})
    const other = spots.find(one => one.who === to)
    if (reply !== undefined || !other || hands.show(me, other).five?.at !== at) return
    clearTimeout(answer)
    answer = setTimeout(() => {
      if (!human(to)) receive({from: to, to: me, reply: at, at: Date.now()})
    }, 1400)
  }
  function offer() {
    if (visitors().length || document.hidden || mine.does === 'writes' || quiet(me)) return
    if (document.activeElement?.closest('input,textarea,[contenteditable]:not([contenteditable="false"]),[role="textbox"]')) return
    const other = spots.find(one => available(one.who) && !quiet(one.who))
    if (other) receive({from: other.who, to: me, at: Date.now()})
  }
  return {
    ...cast, five,
    say(place) { mine = place; tabs.call(!!place.call); cast.say(place) },
    hear(run) {
      show = run
      const stop = cast.hear(all => { spots = all; refresh() })
      if (window.top === window && Math.random() < .2) surprise = setTimeout(offer, 35_000)
      return () => {
        show = undefined
        clearTimeout(surprise); clearTimeout(answer); clearTimeout(expiry)
        tabs.close(); stop()
      }
    },
  }
}
