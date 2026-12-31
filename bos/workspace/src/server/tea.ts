// origin: siso build. One kettle per occupied place. No rounds or attendance go into the database.
import type { Spot, TeaView } from '../base/model.ts'
import { evaluateQuietHours } from '../bell/quiet.ts'
import { known } from '../rota/who.ts'
import type { World } from '../base/line.ts'

const FIVE = 300_000, HOT = 30_000
type Round = { host: string; drink: 'tea' | 'coffee'; id: number; until: number; ready: boolean; invited: Set<string>; joined: Set<string> }

export function teaRounds(here: World, spots: Map<string, Spot>, canShare: (a: string, b: string) => boolean) {
  const rounds = new Map<string, Round>()
  // Only published rota places count. An unknown location in a split office is not a shared location.
  function present(now: number) {
    const users = new Map<string, string>()
    if (!spots.size) return users
    const house = here.one('house', 'house')
    const places = new Map<string, string>()
    for (const duty of known(here)) if (duty.who && duty.start <= now && now < duty.end && duty.place?.trim()) {
      places.set(duty.who, duty.place.trim().toLowerCase())
    }
    const busy = new Set([...spots.values()].filter(s => s.call).map(s => s.who))
    for (const { who, tab } of spots.values()) {
      const person = here.one('person', who)
      if (!tab || !person || person.agent || person.left || person.access === 'guest' || person.talent || busy.has(who)) continue
      if (evaluateQuietHours(now, { person, house }).quiet) continue
      if (!places.size || places.has(who)) users.set(who, places.get(who) ?? '')
    }
    return users
  }
  function active(now: number) {
    const users = present(now)
    for (const [place, r] of rounds) {
      if (r.until <= now || (!r.ready && users.get(r.host) !== place)) rounds.delete(place)
    }
    return users
  }
  function act(who: string, input: unknown, now = Date.now()) {
    if (!input || typeof input !== 'object') return false
    const { action, id } = input as Record<string, unknown>
    const users = active(now), place = users.get(who)
    if (place === undefined) return false
    const r = rounds.get(place)
    if (action === 'tea' || action === 'coffee') {
      if (r) return false
      const invited = new Set([who])
      for (const [other, at] of users) if (at === place && canShare(other, who)) invited.add(other)
      rounds.set(place, { host: who, drink: action, id: now, until: now + FIVE, ready: false, invited, joined: new Set([who]) })
      return true
    }
    if (!r || id !== r.id || r.ready || !r.invited.has(who)) return false
    if (action === 'join') r.joined.add(who)
    else if (action === 'ready' && r.host === who) { r.ready = true; r.until = now + HOT }
    else if (action === 'cancel' && r.host === who) rounds.delete(place)
    else return false
    return true
  }
  function views(now: number) {
    const result = new Map<string, TeaView>()
    let next = Infinity
    if (!rounds.size) return { result, next }
    const users = active(now)
    for (const [place, r] of rounds) {
      const { id, drink, host, until, ready } = r
      next = Math.min(next, until, (Math.floor(now / 60_000) + 1) * 60_000)
      for (const who of r.invited) {
        const joined = r.joined.has(who)
        if (users.get(who) !== place || (ready && !joined) || (who !== host && !canShare(who, host))) continue
        const cups = who === host && !ready ? [...r.joined].filter(p => users.get(p) === place && (p === host || canShare(p, host))).map(p =>
          ({ who: p, how: here.one('person', p)?.personal?.['desk.mug']?.value ?? '' })) : undefined
        result.set(who, { id, drink, host, until, ready, joined, cups })
      }
    }
    return { result, next }
  }
  return { act, views, present }
}
