// origin: siso build. What a module other than this one puts into the calendar: a show, somebody's booking. Each module says it in its own
// `days.ts` and names that file in `all.tsx`, so it comes with the calendar and not before.
import type { Box } from '../base/box.ts'
import type { Tone } from '../base/model.ts'

export interface Dated { id: string; title: string; start: number; end: number; /** Whole days; `end` is the midnight after the last. */ all?: boolean; tone: Tone; href?: string; line?: string; /** Whose day it takes. */ who?: string[] }
/** `icon` as `Glyph` knows it. `between` gives what touches these days, the end not counted. */
export interface Days { icon: string; between: (box: Box, from: number, until: number) => Dated[] }
