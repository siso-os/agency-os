// uihub: siso:bos-grace
// origin: siso build. useGrace: a few seconds in which an answer has been given and nothing has happened yet, in the kit's toast. The sister of useUndo: that one
// does it at once and turns it round; this one waits, for what cannot be turned round (money that leaves, a message that is sent, somebody who is told no).
// While it waits the toast says so and never "done"; a ring empties, and stands still while it is pointed at or reached by keyboard. Undone, nothing ever was.
// Where the row itself shows the ring and its way back, name it (`at`): the toast then stays away until that row has left the window, so there is never a second Undo.
// Ctrl or ⌘ Z takes back the last one. Whoever leaves the page has made up their mind: it goes at that moment and is not lost.
import type { ReactNode } from 'react'
import './grace.css'

export const GRACE_MS = 6000
/** What became of it. `line` says the part a title has no room for. */
export interface GraceEnd { type?: 'success' | 'info' | 'warning' | 'error'; title: string; line?: string; /** Told on the page also where the row has shown that it was done: it took longer than a look. */ tell?: true; icon?: ReactNode; action?: { label: string; onClick: () => void } }
export interface GraceOptions {
  /** What was answered: "Pay Green Farm $1,380". */
  title: string
  /** What it is doing, never that it is done: "Approving". */
  line: string
  /** Does it, and says what became of it, read from what is there afterwards. */
  go: () => GraceEnd | Promise<GraceEnd>
  /** It was taken back before anything happened: puts the page as it was. */
  back: () => void
  /** Said after it was taken back; "Undone" when left out. */
  undone?: string
  /** The rows that show the wait themselves, each with its way back (`data-undo` on that button). The toast comes only when none of them is in the window. */
  at?: readonly Element[]
  ms?: number
}
/** The time that is left, as a ring that empties. */
export const GraceRing = ({ ms = GRACE_MS, gone = 0, size = 20 }: { ms?: number; /** So much of it is over already. */ gone?: number; size?: number }) => <svg className="bos-grace" viewBox="0 0 20 20" width={size} height={size} style={{ '--ms': `${ms}ms`, '--gone': `${-gone}ms` } as Record<string, string>} aria-hidden="true"><circle cx="10" cy="10" r="8" /><circle cx="10" cy="10" r="8" pathLength="100" /></svg>
