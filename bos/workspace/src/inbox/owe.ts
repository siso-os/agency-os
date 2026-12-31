// origin: siso build. Who waits for a word from us, whichever way they came: a talk, a form they filled in, a comment under an evening live. Whoever
// waits longest stands first. How long is too long counts only the hours we are open. No page in here: the inbox, a phone and the agents ask the same.
import type { Box } from '../base/box.ts'
import type { Hours, Thread } from '../base/model.ts'
import { doorsOf } from '../cover/shifts.ts'
import { heapOf, inHeap, waited } from './threads.ts'
import { toLook } from '../evening/look.ts'

export interface Owed { id: string; name: string; /** Since when. Left out: it came back by itself, and nobody waits for an answer. */ since?: number; /** How far their patience is used up: 1 is as long as we promised. */ share: number
  threads?: Thread[]; thread?: Thread; /** Under an evening live: which, what they wrote, and how much more of it waits. */ live?: { id: string; name: string; words: string; more: number } }

/** Everybody we owe a word, the longest wait first. What is done is in none of it, however long it waited. */
export function owed(box: Pick<Box, 'all' | 'one'>, now = Date.now(), threads: Thread[] = box.all('thread')): Owed[] {
  const house = box.one('house', 'house'), all: Owed[] = inHeap(threads, 'open', now).map((thread) => ({ id: thread.id, name: thread.who.name, ...(thread.since ? { since: thread.since } : {}), share: waited(thread, ((desk) => (desk ? doorsOf(box, desk) : house))(box.one('desk', thread.desk)), now), thread }))
  for (const one of box.all('evening')) {
    // While it is on, whoever speaks answers aloud.
    if (one.state !== 'over') continue
    const by = new Map<string, Owed>()
    for (const word of [...toLook(one)].sort((a, z) => a.at - z.at)) {
      const had = by.get(word.who); if (had) { had.live!.more += 1; continue }
      by.set(word.who, { id: `${one.id} ${word.id}`, name: word.who, since: word.at, share: waited({ since: word.at }, house, now), live: { id: one.id, name: one.name, words: word.words, more: 0 } })
    }
    all.push(...by.values())
  }
  // Every open interval overlaps now. Keep simultaneous conversations in the same inbox distinct.
  const groups = new Map<string, Owed[]>(), result: Owed[] = []
  const inbox = (thread: Thread) => thread.desk ?? (thread.wire + '/' + (thread.line ?? ''))
  for (const wait of all.sort((a, z) => (a.since ?? Infinity) - (z.since ?? Infinity))) {
    const thread = wait.thread
    if (!wait.since || !thread?.row) { result.push(wait); continue }
    const group = groups.get(thread.row) ?? []
    const earlier = group.find(one => !one.threads!.some(each => inbox(each) === inbox(thread)))
    if (earlier) {
      earlier.threads!.push(thread)
      earlier.share = Math.max(earlier.share, wait.share)
    } else {
      wait.threads = [thread]
      group.push(wait)
      groups.set(thread.row, group)
      result.push(wait)
    }
  }
  return result.sort((a, z) => Number(!a.since) - Number(!z.since) || (a.since ?? 0) - (z.since ?? 0))
}
/** The figure over the list: how many wait, how many of them longer than we promised, and since when the first. */
export const owedSum = (all: Owed[]) => ({ n: all.length, long: all.filter((one) => one.share >= 1).length, first: all[0]?.since })
/** Somebody spoke with them: whatever they asked before that is answered. */
export function answeredBy(box: Box, to: { row?: string; thread?: string }, at = Date.now()): number {
  const some = box.all('thread').filter((one) => (one.id === to.thread || (!!to.row && one.row === to.row)) && heapOf(one, at) === 'open' && !!one.since && one.since <= at)
  for (const { since: _since, until: _until, ...rest } of some) box.put('thread', { ...rest, state: 'waiting' })
  return some.length
}
/** What was promised, in its own unit. */
export const promised = (hours: Hours): { n: number; of: 'min' | 'h' } => (hours.soon >= 60 && hours.soon % 60 === 0 ? { n: hours.soon / 60, of: 'h' } : { n: hours.soon, of: 'min' })
