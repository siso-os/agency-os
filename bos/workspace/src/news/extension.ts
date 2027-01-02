// origin: siso build. The newsletter, declared to the core: it finds this file where it stands, and imports nothing of this module.
import { defineExtension } from '../../packages/sdk/index.ts'
import type { NewsPort } from '../server/ports.ts'
import { openNewsDoor } from './door.ts'
import { NEWS } from './letters.ts'
import { openLetters } from './round.ts'

const news: NewsPort = { path: NEWS, door: openNewsDoor, round: openLetters }
export default defineExtension({ contract: 1, id: 'news', version: '1.0.0', name: { en: 'Newsletter', vi: 'Bản tin' }, services: { news } })
