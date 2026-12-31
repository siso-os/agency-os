// origin: siso build. All of it, for the whole page, once. The kit's Button and its messages call it, so an app that uses the kit has it by itself.
import { answerPresses } from './press.ts'
import { notePresses } from './answer.ts'
import { feelChanges } from './feel.ts'
import './touch.css'

let ends: (() => void) | undefined
/** Starts the press, the answers and the feel, if they do not run yet. Gives back what ends them. */
export function touch(): () => void {
  if (!ends) { const all = [answerPresses(), notePresses(), feelChanges()]; ends = () => { for (const end of all) end(); ends = undefined } }
  return ends
}
