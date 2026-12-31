// origin: kit build. One clock for every "5 minutes ago" on the page: it turns once a minute and stops when nothing is watching.
export const MINUTE = 60_000
let tick = 0
const watching = new Set<() => void>()
let clock: ReturnType<typeof setInterval> | undefined
export const watchMinute = (f: () => void) => {
  watching.add(f)
  clock ??= setInterval(() => { tick++; for (const g of watching) g() }, MINUTE)
  return () => { watching.delete(f); if (!watching.size) { clearInterval(clock); clock = undefined } }
}
export const ticks = () => tick
