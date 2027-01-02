// origin: siso build. The open jobs, declared to the core: it finds this file where it stands, and imports nothing of this module.
import { defineExtension } from '../../packages/sdk/index.ts'
import type { HiringPort } from '../server/ports.ts'
import { openJobsDoor } from './door.ts'
import { JOBS } from './jobs.ts'
import { lettersOut, outOfTime } from './round.ts'

const hiring: HiringPort = { path: JOBS, door: openJobsDoor, lettersOut: (box, send, inTurn) => lettersOut(box, send, inTurn), outOfTime: (box) => outOfTime(box) }
export default defineExtension({ contract: 1, id: 'hiring', version: '1.0.0', name: { en: 'Hiring', vi: 'Tuyển dụng' }, services: { hiring } })
