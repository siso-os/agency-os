// A scope is an authorization decision made by the host, never a client-supplied filter.
import type { Entry, LogCheck } from '../chain.ts'

export type StoreContext = { tenantId: string; scope: string } & (
  | { readonly: true }
  | { readonly?: false; writerEpoch: number; releaseId: string }
)
export type StoreFencing = 'agency_os' | 'bedrock'
export interface StoreOptions { fencing?: StoreFencing }
export interface WriterControl { activeRelease: string; writerEpoch: number; opened: boolean }
export interface Store {
  transaction<T>(context: StoreContext, work: (tx: StoreTransaction) => Promise<T>): Promise<T>
}

export interface Item {
  kind: string
  id: string
  sortKey: string
  value: Record<string, unknown>
  money?: { amount: number | bigint; currency: 'VND'; minorDigits?: 0 }
}
export interface PageRequest { kind: string; limit?: number; order?: 'asc' | 'desc'; cursor?: string }
export interface ItemPage { rows: Item[]; nextCursor: string | null; total: number; revision: number; historyGeneration: string }
export interface BootSummary { counts: Record<string, number> }
export type AuditEntry = Omit<Entry, 'n'>
export interface AuditHead { n: number; hash: string }
export interface JobLease { id: string; writerEpoch: number; leaseToken: string; expiresAt: number }
export interface FilePiece { fileId: string; n: number; type: string; bytes: Uint8Array<ArrayBuffer> }
export interface StoreTransaction {
  items: {
    get(kind: string, id: string): Promise<Item | null>
    put(item: Item): Promise<void>
    delete(kind: string, id: string): Promise<boolean>
    page(request: PageRequest): Promise<ItemPage>
    bootSummary(): Promise<BootSummary>
  }
  audit: {
    append(entry: AuditEntry): Promise<AuditHead>
    erase(operationId: string, who: string, at: number, clean: (entry: Entry) => Entry | null): Promise<AuditHead>
    verify(): Promise<LogCheck>
  }
  approvals: {
    issue(id: string, revision: number): Promise<void>
    consume(id: string, expectedRevision: number): Promise<void>
  }
  jobs: {
    claim(id: string, durationMs: number): Promise<JobLease | null>
    complete(lease: JobLease): Promise<void>
  }
  effects: {
    intent(id: string, digest: string): Promise<{ created: boolean; result: string | null }>
    finish(id: string, digest: string, result: string): Promise<void>
    replay(id: string, digest: string): Promise<string | null>
  }
  files: {
    put(piece: FilePiece): Promise<void>
    get(fileId: string, n: number): Promise<FilePiece | null>
    remove(fileId: string): Promise<void>
  }
  checkpoints: {
    put(name: string, value: string): Promise<void>
    get(name: string): Promise<string | null>
  }
  writerControl: { read(): Promise<WriterControl> }
}
