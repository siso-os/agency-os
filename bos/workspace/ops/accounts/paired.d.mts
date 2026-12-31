import type { Runner } from '../../src/accounts/sessions.ts'
export function bind(port: object, key: Uint8Array, house: string): (source: object, data: unknown) => boolean
export function pairedRunner(house: string, fixtures: { account: string; mailbox: string; password: string }[]): Runner & {
  connected: Promise<void>
  close(): Promise<void>
}
