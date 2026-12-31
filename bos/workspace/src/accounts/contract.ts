// origin: siso build. Only these fields cross the workspace boundary.
export interface Cost { id: string; currency: string; monthly: number; renew: string | null }
export interface Desk { online: boolean; costs: Cost[]; /** Spend is joined and did not answer. */ lost?: true }
export interface Screen {
  address: string
  until: number
  code?: { digits: string; until: number }
}
export interface AccountSource {
  desk(): Promise<Desk>
  open(id: string): Promise<Screen>
  frame(address: string, signal: AbortSignal): Promise<Blob>
  close(address: string): Promise<void>
  decide(id: string, request: string, allow: boolean): Promise<void>
}
