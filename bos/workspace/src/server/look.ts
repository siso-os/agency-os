// origin: siso build. The cards of links, read once for everybody here. Only the pictures a page itself names are handed on, so this is
// no way to fetch whatever one likes.
import type { Linked, Reached } from '../base/model.ts'
import { lookAt } from '../links/look.ts'

const KEPT = 6 * 3_600_000, SOON = 600_000, MOST = 600
/** One that did not answer is asked again after ten minutes. */
export function openLook() {
  const had = new Map<string, { until: number; said: Promise<Linked> }>()
  return (url: string, reach: (address: string) => Promise<Reached>): Promise<Linked> => {
    const now = Date.now(), was = had.get(url); if (was && was.until > now) return was.said
    had.delete(url); if (had.size >= MOST) had.delete(had.keys().next().value!)
    const one = { until: now + KEPT, said: lookAt(url, reach) }; had.set(url, one); one.said.catch(() => { one.until = now + SOON })
    return one.said
  }
}
/** The card as a page gets it: its pictures come from here. */
export const handedOn = ({ picture, icon, ...said }: Linked): Linked => { const from = (what: string) => `/look/${what}?at=${encodeURIComponent(said.url)}`; return { ...said, ...(picture ? { picture: from('picture') } : {}), ...(icon ? { icon: from('icon') } : {}) } }
export const drawn = ({ bytes, type }: { bytes: Uint8Array<ArrayBuffer>; type: string }) => new Response(bytes, { headers: { 'content-type': type, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'cache-control': 'private, max-age=604800', 'cross-origin-resource-policy': 'same-origin' } })
