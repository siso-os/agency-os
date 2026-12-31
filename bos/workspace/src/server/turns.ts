// origin: siso build. One thing at a time, so that nothing sees half a save. What takes long is done in bites, and whoever has something short goes
// between them: a save never waits for the rest of somebody's report.

/** So long the short ones may go before one bite is done all the same: a report gets on, however busy it is. */
const MOST = 100
/** So long it goes on without looking whether somebody new has come. */
const BREATH = 2

export interface Turns {
  /** Alone, in the order they came. */
  inTurn<T>(run: () => Promise<T>): Promise<T>
  /** Bite by bite, until it says it is done. Anything may have changed between two bites: each one looks for itself who asks and what they may see. */
  givingWay(bite: () => Promise<boolean>): Promise<void>
  /** Concurrent read-only fast lane: runs immediately on the WAL reader without serializing behind queued writes. */
  readOnly<T>(run: () => Promise<T>): Promise<T>
  /** Nobody is at work and nobody waits. For who closes. */
  idle(): Promise<void>
}

export function turns(clock: () => number = () => performance.now()): Turns {
  const short: (() => Promise<void>)[] = [], wide: { bite: () => Promise<boolean>; done: () => void; fail: (error: unknown) => void }[] = []
  const quiet: (() => void)[] = []
  let going = false, breath = 0, since = 0, activeReads = 0
  const settle = () => {
    if (!going && activeReads === 0) for (const done of quiet.splice(0)) done()
  }
  const work = async () => {
    breath = clock()
    while (short.length || wide.length) {
      if (short.length && !(wide.length && clock() - since > MOST)) await short.shift()!()
      else {
        const one = wide.shift()!
        // Whoever else has something long is next, so that two reports get on together.
        try { if (await one.bite()) one.done(); else wide.push(one) } catch (error) { one.fail(error) }
        since = clock()
      }
      if (clock() - breath > BREATH) {
        // Leave a full turn between batches for the previous answer to reach the socket.
        await new Promise<void>(done => setImmediate(() => setImmediate(done)))
        breath = clock()
      }
    }
    going = false
    settle()
  }
  const go = () => { if (going) return; going = true; void Promise.resolve().then(work) }
  return {
    inTurn: <T>(run: () => Promise<T>) => new Promise<T>((done, fail) => {
      // Never throws here: whoever asked is told, and the next one gets their turn.
      short.push(async () => { try { done(await run()) } catch (error) { fail(error) } })
      go()
    }),
    givingWay: (bite) => new Promise<void>((done, fail) => {
      if (!wide.length) since = clock()
      wide.push({ bite, done, fail })
      go()
    }),
    readOnly: async <T>(run: () => Promise<T>) => {
      activeReads += 1
      try { return await run() } finally { activeReads -= 1; settle() }
    },
    idle: () => (going || activeReads > 0 ? new Promise<void>((done) => { quiet.push(done) }) : Promise.resolve()),
  }
}
