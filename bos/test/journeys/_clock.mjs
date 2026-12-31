// A server whose clock a journey can move on (`goOn` in lib.mjs): what only comes with time, a month that ended, is lived through and not written into the data.
// Loaded before the server with `--import`. The file named in JOURNEY_CLOCK holds how many milliseconds ahead it is.
import { readFileSync } from 'node:fs'

const Real = Date, at = process.env.JOURNEY_CLOCK
let ahead = 0
const look = () => { try { ahead = Number(readFileSync(at, 'utf8')) || 0 } catch { ahead = 0 } }
look(); setInterval(look, 50).unref()
globalThis.Date = class extends Real {
  constructor(...asked) { if (asked.length) super(...asked); else super(Real.now() + ahead) }
  static now() { return Real.now() + ahead }
}
