// origin: siso build. An old address is asked for: whoever comes by it is sent on, for good, and it is counted how often that still happens. Nobody is remembered.
// Uses are gathered for a moment and written together.
import type { Box } from '../base/box.ts'
import { isMachine, KEEPS_DAYS, tapped } from '../came/route.ts'
import { slowed } from '../wires/web.ts'
import { houseAt } from '../server/outside.ts'
import { dayAt } from '../shop-brand/rewards.ts'
import { leads, onwards } from './moved.ts'

const MINUTE = 60_000, GATHER = 4_000
export function openOld({ box, inTurn }: { box: Box; inTurn: <T>(run: () => Promise<T>) => Promise<T> }) {
  const counting = slowed(20, MINUTE), wait = new Map<string, number>(); let timer: ReturnType<typeof setTimeout> | undefined
  const write = () => inTurn(async () => {
    timer = undefined; if (!wait.size) return
    const some = [...wait]; wait.clear(); const zone = box.one('house', 'house')?.zone ?? 'UTC', day = dayAt(Date.now(), zone), first = dayAt(Date.now() - KEEPS_DAYS * 86_400_000, zone)
    box.quietly(() => { for (const [id, many] of some) { const one = box.one('moved', id); if (one) box.patch('moved', id, { uses: tapped(one.uses, day, many, first) }) } })
    await box.settled()
  }).catch((error) => console.error(error))
  return {
    write, stop: async () => { if (timer) { clearTimeout(timer); await write() } },
    /** Where an address that nothing answers leads now. Nothing: it was never ours. */
    open(request: Request, from: string): Response | undefined {
      if (request.method !== 'GET' && request.method !== 'HEAD') return
      const { pathname, search } = new URL(request.url), one = leads(box.all('moved'), `${pathname}${search}`); if (!one) return
      if (request.method === 'GET' && !isMachine(request.headers.get('user-agent')) && !counting(houseAt(from))) { wait.set(one.id, (wait.get(one.id) ?? 0) + 1); timer ??= setTimeout(() => void write(), GATHER) }
      // For good, but asked again after an hour: whoever takes it back is believed the same day.
      return new Response(null, { status: 301, headers: { location: onwards(one.to, `${pathname}${search}`), 'cache-control': 'public, max-age=3600', 'referrer-policy': 'strict-origin-when-cross-origin' } })
    },
  }
}
