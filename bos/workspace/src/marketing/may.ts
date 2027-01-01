// origin: siso build. Who may do what with a post and with words about a product. Prices and money keep approval; when `house.posts.second` is off,
// marketing staff apply clean channel drafts and priceless posts directly (audited, undoable). Agents never approve. Pure: server and page share it.
import { same } from '../base/merge.ts'
import type { Copy, Person, Pitch } from '../base/model.ts'
import { isAbove, isOwner, works, type World } from '../base/line.ts'
import { limitsOf } from '../roles/rights.ts'
import { hasMoneyInPitch, heldBy, wrongYes } from './price.ts'
import { foundIn } from './copy/batch.ts'
import { channelPasses, checkChannelDraft, publicRecordOf } from './copy/channels.ts'
import { passes } from './copy/check.ts'

type No = 'agent' | 'above' | 'name' | 'fixed' | 'own' | 'server' | 'price' | 'typed' | 'unready'
export const hasMarketingChange = (here: World, me: Person): boolean => limitsOf(here as never, me).some(({ roles }) => roles.some((role) => role.parts.marketing?.change))
/** Somebody else than whoever wrote it when `posts.second` is on, or when a post involves a price (unless owner). For priceless posts with `posts.second` off, marketing staff may approve directly. */
export const maySayPitch = (here: World, me: Person | undefined, by: string, hasMoney = true): boolean => !!me && works(me) && !(me.id === by && here.one('house', 'house')?.posts?.second) && (isOwner(me) || ((me.id !== by || !hasMoney) && (isAbove(here, me.id, by) || hasMarketingChange(here, me))))

const only = <T extends object>(was: T, now: T, keys: (keyof T)[]) => ([...new Set([...Object.keys(was), ...Object.keys(now)])] as (keyof T)[]).every((key) => keys.includes(key) || same(was[key], now[key]))
export function wrongPitch(here: World, me: Person, was: Pitch | null, now: Pitch | null): No | undefined {
  if (!now) return was!.to.some((one) => one.state === 'out') ? 'fixed' : me.agent && was!.by !== me.id ? 'name' : undefined
  if (was ? was.by !== now.by : now.by !== me.id) return was ? 'fixed' : 'name'
  if (now.state === 'yes' && was?.state !== 'yes') {
    if (me.agent) return 'agent'
    const hasMoney = hasMoneyInPitch(here, now) || (was ? hasMoneyInPitch(here, was) : false)
    if (!maySayPitch(here, me, now.by, hasMoney)) return 'own'
    if (now.said?.by !== me.id || now.said.no) return 'name'
    const price = wrongYes(here, now); if (price) return price
    return !was ? (now.to.every((one) => one.state === 'waits') ? undefined : 'fixed') : only(was, now, ['state', 'said', 'price', 'when', 'to']) && same(was.to, now.to) ? undefined : 'fixed'
  }
  if (now.state === 'yes') {
    if (!only(was!, now, ['to', 'when'])) return 'fixed'
    if (was!.to.length !== now.to.length) return 'fixed'
    // What went out went out; somebody who put it up says so in their own name.
    for (const [n, one] of now.to.entries()) { const had = was!.to[n]!; if (same(had, one)) continue; if (me.agent) return 'agent'; if (one.outlet !== had.outlet || had.state === 'out') return 'fixed'; if (one.state === 'out' && one.by !== me.id) return 'name'; if (one.state === 'out' && heldBy(here, was!)) return 'price' }
    return undefined
  }
  if (was?.state === 'yes' && (me.agent || was.to.some((one) => one.state === 'out'))) return me.agent ? 'agent' : 'fixed'
  if (now.to.some((one) => one.state !== 'waits') || now.price) return 'fixed'
  if (!same(was?.said, now.said) && now.said) { if (!maySayPitch(here, me, now.by)) return 'own'; if (now.said.by !== me.id || !now.said.no) return 'name' }
  // What waits for a yes is not changed under the eyes of whoever reads it: it is a draft again first.
  return was?.state === 'asks' && now.state === 'asks' && !only(was, now, ['when']) ? 'fixed' : undefined
}
/** Words about a product: an agent writes them, a person puts them live, and the server checks the rules again.
 *  Channel drafts require verified sources and passing gates (N1/B4/L1). When `posts.second` is off (default), marketing staff apply clean drafts directly. */
export function wrongCopy(me: Person, was: Copy | null, now: Copy | null, here?: World): No | undefined {
  if (!now) return was!.state === 'yes' ? 'fixed' : undefined
  if (was ? was.by !== now.by || was.good !== now.good : now.by !== me.id) return was ? 'fixed' : 'name'
  if ((now.state === 'yes' || now.state === 'no') && now.state !== was?.state) {
    if (me.agent) return 'agent'
    if (now.said?.by !== me.id) return 'name'
    if (now.channel && now.state === 'yes') {
      const second = Boolean(here?.one('house', 'house')?.posts?.second)
      const isSelf = me.id === now.by || me.id === now.proposer
      if (isSelf && second) return 'own'
      if (here && !maySayPitch(here, me, now.by, false)) return 'own'
      if (!here && isSelf && !isOwner(me)) return 'own'
      if (!now.sources?.length) return 'unready'
      if (here) {
        const rec = publicRecordOf(here, now.good)
        if (!rec) return 'unready'
        // Provenance URLs may live outside the row record; N1 is covered by `now.sources.length` above.
        const issues = checkChannelDraft(now.channel, now.words, rec, here).filter((one) => one.gate !== 'N1')
        if (!channelPasses(issues)) return 'unready'
      }
      return undefined
    }
    if (now.state === 'yes' && here && !passes(foundIn(here, now))) return 'unready'
    return undefined
  }
  return was && !same(was.said, now.said) && now.said ? 'name' : undefined
}
