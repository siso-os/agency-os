// origin: siso build. Kinds and menu metadata for Marketing. Browser-safe, zero React/server imports.
import { defineModuleKinds, kind } from '../base/kind.ts'
import type { AdvertDay, Net } from '../base/model.ts'

export type StintKind = 'web' | 'photos' | 'post' | 'again' | 'other'
export type PostChannel = 'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'google_business' | 'web'
/** Work on marketing that is done: something put on the website, photos made, a post passed on, or a recorded channel post link. Posts that went out count by themselves. */
export interface Stint {
  id: string; did: StintKind; net?: Net | 'web' | 'others'; /** Whom it was passed on to. */ to?: string; words: string; good?: string; pitch?: string; note?: string; by: string; at: number
  /** Unified channel post link metadata (single source of truth across UI, REST, and MCP). */
  postChannel?: PostChannel; url?: string; canonicalUrl?: string; via?: 'ui' | 'api' | 'mcp' | 'pitch' | 'copy'; batchId?: string
}

export interface AdBatch {
  id: string; by: string; at: number; undone?: number; removedBy?: string
  source: 'file'; net: Net; platform?: string; kind: 'ad' | 'product'; file: string; sha256: string
  from: string; until: string; rows: number; added: number; changed: number
  edits: { id: string; created: boolean; days: { before?: AdvertDay; after: AdvertDay }[] }[]
}

export interface AdNames { id: string; by: string; at: number; brand: string; format: string; audience: string }

export const marketing = defineModuleKinds({
  id: 'marketing',
  source: ({ get, raw }) => ({
    advertWork: () => get('/modules/marketing/today'),
    advertRequest: (query, file) => raw('/modules/marketing/adverts?' + query, { method: 'POST', body: file }),
    reportArticleLinks: (body) => raw('/modules/marketing/article-links', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    recordPostLinks: (body) => raw('/modules/marketing/post-links', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    undoPostLink: (body) => raw('/modules/marketing/post-links/undo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    revokePostLink: (body) => raw('/modules/marketing/post-links/revoke', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    postLinksReport: (query) => raw('/modules/marketing/post-links/report' + (query ? '?' + query : ''), { method: 'GET' }),
  }),
  page: { part: 'marketing', group: 'push', sideGroup: 'push', after: '^' },
  kinds: {
    adNames: kind<AdNames>('marketing'),
    adBatch: kind<AdBatch>('marketing'),
    stint: kind<Stint>('marketing'),
  },
})

declare module '../base/kind.ts' {
  interface HouseFields {
    /** So much a week marketing means to do, by network, by kind of work and by person (`marketing/team.ts`). */ aims?: Record<string, number>
    /** Brand voice, banned words, allowed links/hotline and search-basics thresholds checked before text goes out (`marketing/copy/check.ts`). */ copyRules?: import('./copy/check.ts').CopyRules
    /** Of a post before it goes out: `second`, whoever wrote it never says yes to it, not even an owner; `typed`, a price typed by hand is only warned about (`marketing/price.ts`). */ posts?: { second?: true; typed?: 'warn' }
  }
  interface SourceFields {
    advertWork?(): Promise<import('./adverts/today.ts').Work>
    advertRequest?(query: URLSearchParams, file?: File): Promise<Response>
    reportArticleLinks?(body: import('./copy/article-links.ts').ReportArticleLinksInput): Promise<Response>
    recordPostLinks?(body: import('./post-links.ts').RecordPostLinksInput): Promise<Response>
    undoPostLink?(body: { id?: string; batchId?: string }): Promise<Response>
    revokePostLink?(body: { id: string }): Promise<Response>
    postLinksReport?(query?: string): Promise<Response>
  }
}
