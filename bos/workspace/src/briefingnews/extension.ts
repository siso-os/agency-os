// origin: siso build. The news from outside, declared to the core: it finds this file where it stands, and imports nothing of this module.
import { defineExtension } from '../../packages/sdk/index.ts'
import type { OutsideNewsPort } from '../server/ports.ts'
import { openNews } from './round.ts'

const outside: OutsideNewsPort = { open: openNews }
export default defineExtension({ contract: 1, id: 'briefingnews', version: '1.0.0', name: { en: 'News from outside', vi: 'Tin bên ngoài' }, services: { 'outside-news': outside } })
