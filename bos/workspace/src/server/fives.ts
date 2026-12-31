// origin: siso build. One pending pair at a time for either person. No message, notice or history.
import type { Spot } from '../base/model.ts'

type Pair = { from: string; to: string; at: number; hit?: number }
export function fives() {
  const hands = new Map<string, Pair>(), rest = new Map<string, number>()
  function trim(now: number, available: (id:string)=>boolean) {
    let next = Infinity
    for (const [id,pair] of hands) {
      const until = pair.hit ? pair.hit + 1260 : pair.at + 20_000
      if (until <= now || !available(pair.from) || !available(pair.to)) hands.delete(id)
      else next = Math.min(next,until)
    }
    for (const [key,until] of rest) {
      if (until <= now) rest.delete(key)
      else next = Math.min(next,until)
    }
    return next
  }
  function ask(from:string,to:string,reply:number | undefined,now:number) {
    const pair = hands.get(from)
    // The two invitations may cross before either person has seen the other.
    if (reply !== undefined || (pair?.to===from && pair.from===to)) {
      if (pair && pair.to===from && pair.from===to && (reply===undefined || pair.at===reply) && !pair.hit && now < pair.at+20_000) pair.hit = now+220
      return
    }
    const key = JSON.stringify([from,to])
    if (from===to || pair || hands.has(to) || (rest.get(key) ?? 0)>now) return
    const offer = {from,to,at:now}
    hands.set(from,offer)
    hands.set(to,offer)
    rest.set(key,now+60_000)
  }
  function show(who:string,spot:Spot):Spot {
    const pair = hands.get(who)
    if (!pair || (pair.from===who ? pair.to : pair.from)!==spot.who) return spot
    return {...spot, five:{from:pair.from,at:pair.at,hit:pair.hit}}
  }
  return {trim,ask,show}
}
