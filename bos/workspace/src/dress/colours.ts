// origin: siso build. What a business wears, from the colours of its logo. Which of them it acts with, and whether another stands beside
// it. That words read on each is worked out where a look is made (own-look.ts), so any colour may be picked here.
import { hexOf, lchOf } from '@siso-blocks/bos'

/** A black, a white or a grey logo: the app goes black and white with it. */
export const INK = '#1b1c20'
/** Less than this and an eye calls it grey; `COLOUR` and more, and it is somebody's colour. */
const GREY = .03, COLOUR = .06
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)

export interface Wears { look: string; /** Said also when there is none, so the last logo's second colour goes with it. */ second: string | undefined }
/** `colours` as read from the logo, the strongest first. `picked`: the one somebody chose among them. */
export function wearsOf(colours: readonly string[], picked?: string): Wears {
  const of = (one: string | undefined) => { const hex = hexOf(one); return hex ? [{ hex, ...lchOf(hex) }] : [] }
  const all = colours.flatMap(of), strongest = all.find((one) => one.c >= COLOUR), first = of(picked)[0] ?? strongest ?? all.find((one) => one.c >= GREY)
  // Black, as the only thing it says or because somebody chose it: then the strongest colour stands beside it, a spark on black and white.
  if (!first || first.c < GREY) return { look: INK, second: strongest?.hex }
  return { look: first.hex, second: all.find((one) => one.hex !== first.hex && one.c >= COLOUR && apart(one.h, first.h) > 28)?.hex }
}
/** The colours to choose among: each once, and one black for all the greys. */
export const choices = (colours: readonly string[]): string[] => [...new Set(colours.flatMap((one) => { const hex = hexOf(one); return hex ? [lchOf(hex).c < GREY ? INK : hex] : [] }))].slice(0, 5)
