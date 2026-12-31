// origin: siso build. A store is an address and a summary. Its catalogue and customers live elsewhere.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

export interface Totals { day: string; orders: number; sales: number }
export interface Look { run?:string; at:number; up:boolean; checkout:boolean; version?:string }
export interface Signal {
  at: number; version: string; up: boolean; checkout: boolean; currency?: string; days?: Totals[]
  run?: string; failed?: boolean; open?: number; target?: string
}
export interface Draft {
  title: string; address: string; client: string; colours: string[]; trade: string; logo?: string
  house?: string; country?: string; city?: string; slug?: string; factoryId?: string; kit?: string
  area?: string; street?: string
}
export interface Store extends Draft {
  id: string; by: string; at: number; signal?: Signal; look?: Look
  hold?: { version: string; reason: string }
  history: { by: string; at: number; what: 'hold' | 'release' | 'version' | 'connect'; detail: string }[]
}
export interface Result {
  store: string; from: string; to: string; ring: number
  state: 'waiting' | 'sent' | 'good' | 'failed' | 'held' | 'moved' | 'unreachable'
  sent?: number; at?: number
}
export interface Run {
  id: string; by: string; at: number; title: string; limit: number; ring: number; back?: string; agency?: string; supersedes?: string
  state: 'running' | 'stopped' | 'done'; stopped?: { by: string; at: number }
  results: Result[]
}
export const stores = defineModuleKinds({
  id: 'stores', page: { part: 'customers', group: 'sell', after: 'customers', few: true }, asks: true, finds: true,
  kinds: {
    stores: kind<Store>('customers', { href: id => to('stores', id), name: one => one.title }),
    storeRun: kind<Run>('customers', { href: id => to('stores', 'updates', id), name: one => one.title }),
  },
})
