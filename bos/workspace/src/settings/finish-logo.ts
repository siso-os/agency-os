// origin: siso build. A logo handed in where nobody could look at it, by an agent or on a command line, is `rough`. The first page that has it before
// it looks: the paper behind it goes, its symbol is found, and its colour is worn when that was asked. A proposal is finished the same way, so
// what somebody says yes to is what they get.
import { useEffect, useState } from 'react'
import type { Box } from '../base/box.ts'
import type { Change, House } from '../base/model.ts'
import type { Logo } from '@siso-blocks/bos'

const seen = new Map<string, Promise<{ logo: Logo; colours: string[] } | null>>()
const seenAs = (url: string) => { let one = seen.get(url); if (!one) { one = import('./take-logo.ts').then(async ({ takeLogo }) => takeLogo(await (await fetch(url)).blob())).catch(() => null); seen.set(url, one) } return one }
export async function finishLogo(box: Box, look = seenAs) {
  const logo = box.one('house', 'house')?.logo; if (!logo?.rough) return
  const got = await look(logo.url), now = box.one('house', 'house')?.logo; if (!now?.rough || now.url !== logo.url) return
  const { rough, ...asItIs } = now, part: Partial<House> = got ? { logo: got.logo, ...(rough === 'colour' && got.colours[0] ? { look: got.colours[0] } : {}) } : { logo: asItIs }
  // What an agent did is the finished logo then, so taking it back still takes back all of it.
  const gave = (one: Change) => { const its = one.of === 'house' ? (one.now as House | null)?.logo : undefined; return !!its?.rough && its.url === logo.url }, deed = box.all('deed').find((one) => one.state === 'done' && one.changes.some(gave))
  box.quietly(() => { box.patch('house', 'house', part); if (deed) box.patch('deed', deed.id, { changes: deed.changes.map((one) => (gave(one) ? { ...one, now: { ...(one.now as House), ...part } } : one)) }) })
}
/** For a page that shows a proposal: it is drawn again when the logo is finished. */
export function useFinishedLogo(box: Box | undefined) { const [, again] = useState(0); useEffect(() => { if (box?.one('house', 'house')?.logo?.rough) void finishLogo(box).then(() => again((n) => n + 1)) }, [box]) }
