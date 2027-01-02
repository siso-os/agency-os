// origin: siso build. The questions a business asks every day, each answered from its own rows, with a model or without one. The first that knows the
// question answers it. A new one is a file beside this and a line here; "How do we handle ...?" is the handbook's (`talk.ts`).
import type { Answers } from '../answer.ts'
import { best } from './best.ts'
import { late } from './late.ts'
import { low } from './low.ts'
import { counts } from './many.ts'
import { margin } from './margin.ts'
import { money } from './money.ts'
import { needs } from './needs.ts'
import { order } from './order.ts'
import { owes } from './owes.ts'
import { rivals } from './rivals.ts'
import { sales } from './sales.ts'
import { shift } from './shift.ts'
import { togo } from './togo.ts'
import { waiting } from './waiting.ts'
import { weowe } from './weowe.ts'

export const ANSWERS: readonly Answers[] = [rivals, owes, weowe, best, ...counts, money, needs, waiting, togo, order, late, low, shift, margin, sales]
