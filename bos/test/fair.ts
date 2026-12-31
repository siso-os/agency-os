// Limits that catch a fault and not a busy machine.

// The most a first page may weigh, in KB as sent. It has room, so that an ordinary feature does not stop at it. What must
// not happen is the whole kit in the first page: the tests that use this also check that much of the kit stays out of it.
export const FIRST_PAGE_KB = 340

/** The milliseconds this process worked. A clock on the wall also counts the time that other programs took. */
export const worked = (): number => { const { user, system } = process.cpuUsage(); return (user + system) / 1000 }

/** The quickest of a few tries, in milliseconds. A busy machine stops one try and not all of them; what is slow by itself is slow every time.
    `before`: what makes it ready again, and is not counted. */
export function quickest(run: () => void, before?: () => void, tries = 5): number {
  let best = Infinity
  for (let n = 0; n < tries; n += 1) { before?.(); const from = performance.now(); run(); best = Math.min(best, performance.now() - from) }
  return best
}
