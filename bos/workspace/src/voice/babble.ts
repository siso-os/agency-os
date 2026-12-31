// origin: siso build. How loud somebody seems who makes no sound. Alone in its file: the made-up company talks from the first second, and needs nothing else of a call.

/** The rise and fall of somebody talking, for whoever makes no sound: the made-up company, and an agent whose words are read. */
export function babble(now: number, seed: number): number {
  const word = Math.sin(now / 71 + seed * 5) * Math.sin(now / 113 + seed * 3), phrase = Math.sin(now / 640 + seed * 2) * .5 + .62
  return Math.max(0, Math.min(1, (Math.abs(word) * .8 + .16) * phrase))
}
/** Everybody rises and falls in their own way. */
export const seedOf = (words: string) => [...words].reduce((sum, one) => (sum * 31 + one.charCodeAt(0)) % 9973, 7) / 97
