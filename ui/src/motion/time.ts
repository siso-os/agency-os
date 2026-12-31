// origin: siso build. The one clock of everything that moves while somebody works: how long, and along which curve. Nothing takes longer than
// MOST; what a person does fifty times a day is over before they look for it. A length or a curve written elsewhere is found by
// bos/test/motion-one-clock.test.ts. The tokens of the same names in tokens/default.css are for styles; these are for code.

/** In milliseconds. */
export const MOVE = {
  /** A press answers. */
  press: 80,
  /** Something small goes: a tip, a menu, a page with nowhere to fold back to. */
  quick: 120,
  /** A sheet or a row goes. */
  leave: 160,
  /** A row changes its place, a list closes up. */
  room: 200,
  /** A page folds back into its row. */
  fold: 160,
  /** A row grows into its page, a dialog comes from what was pressed. */
  grow: 200,
} as const
/** The longest a move may take on a page somebody works in. */
export const MOST = 260

export const EASE = {
  /** Leaves at once and settles: for all that answers a press. */
  out: 'cubic-bezier(.2, .8, .2, 1)',
  /** For what goes away for good. */
  in: 'cubic-bezier(.4, 0, 1, 1)',
} as const

/** Somebody asked for less movement: then things are simply there. */
export const still = () => typeof matchMedia === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches
