// origin: siso build. Keeps the rules going over a workspace: `heard` for an edit that somebody made, `look` for the clock. A page
// (watch.ts) and a server (server/server.ts) both run them with this, each in its own time.
import type { Box } from '../base/box.ts'
import type { Change } from '../base/model.ts'
import { defaultGate, type SendGate } from './flow.ts'
import { after, due, run, wakeWaiting, type Fire, type Sends, type Wake } from './run.ts'

export const OFTEN = 20_000
const KEPT = 60 * 86_400_000
/** `may`: whether a rule may answer to this edit at all. A server says no to one its maker could not have seen. */
export function runRules(box: Box, may: (fire: Fire, change: Change) => boolean = () => true, sends?: Sends, gate: SendGate = defaultGate(box), indexed = false) {
  let chain: string[] = []
  const withChain = (next: string[], fn: () => void) => {
    const had = chain
    chain = next
    try { fn() } finally { chain = had }
  }
  const all = (fires: Fire[], from: string[]) => {
    for (const fire of fires) withChain([...new Set([...from, ...(fire.chain ?? []), fire.rule.id])], () => { run(box, { ...fire, chain }, undefined, sends, gate) })
  }
  const heard = (step: Change[]) => {
    const from = chain
    if (!indexed) for (const change of step) wakeWaiting(box, change, Date.now(), sends, gate, withChain)
    all(step.flatMap((change) => after(box, change, from).filter((fire) => may(fire, change))), from)
  }
  const old = Date.now() - KEPT, gone = box.all('ran').filter((one) => one.at < old && one.state !== 'waiting' && one.state !== 'running')
  if (gone.length) box.quietly(() => { for (const one of gone) box.drop('ran', one.id) })
  const look = (now = Date.now()) => {
    if (!indexed) wakeWaiting(box, undefined, now, sends, gate, withChain)
    all(due(box, now), [])
  }
  const wake = (targets: Wake[], change?: Change, now = Date.now()) => wakeWaiting(box, change, now, sends, gate, withChain, targets)
  return { heard, look, wake, stop: box.heed(heard) }
}
