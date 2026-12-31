// Limits that catch a fault and not a busy machine.

// The most a first page may weigh, in KB as sent. It has room, so that an ordinary feature does not stop at it. What must
// not happen is the whole kit in the first page: the tests that use this also check that much of the kit stays out of it.
export const FIRST_PAGE_KB = 340

/** The milliseconds this process worked. A clock on the wall also counts the time that other programs took. */
export const worked = (): number => { const { user, system } = process.cpuUsage(); return (user + system) / 1000 }
