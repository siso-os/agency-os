// origin: a partner's rules, taken over as code and set on the box.
// Makes a camera's picture small before it goes up: the largest side and the best quality first, until it fits. No page in here: `shrink-canvas.ts` draws each try.
/** So big at most, once it is small. */
export const MOST_BYTES = 500 * 1024
const SIDES = [2000, 1600, 1280, 1024] as const, GOOD = [.86, .78, .68, .55] as const

/** `unread`: no picture this browser can open. `big`: too big even at its smallest. */
export class NoPicture extends Error { readonly why: 'unread' | 'big'; constructor(why: 'unread' | 'big') { super(why); this.why = why } }
/** How large it is with so many pixels on its longer side; never larger than it was. */
export function fitTo(wide: number, high: number, side: number): { wide: number; high: number } {
  const by = Math.min(1, side / Math.max(wide, high))
  return { wide: Math.max(1, Math.round(wide * by)), high: Math.max(1, Math.round(high * by)) }
}
export interface Small { blob: Blob; wide: number; high: number }
/** The first try that fits. `draw` makes one. */
export async function smallest(wide: number, high: number, draw: (wide: number, high: number, good: number) => Promise<Blob | null>, most = MOST_BYTES): Promise<Small> {
  const tried = new Set<string>()
  for (const side of SIDES) {
    const size = fitTo(wide, high, side), key = `${size.wide}x${size.high}`
    // A small picture has one size: only how good it is changes.
    if (tried.has(key)) continue
    tried.add(key)
    for (const good of GOOD) { const blob = await draw(size.wide, size.high, good); if (blob && blob.size > 0 && blob.size <= most) return { blob, ...size } }
  }
  throw new NoPicture('big')
}
