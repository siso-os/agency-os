// origin: siso build. Kinds and menu metadata for Files (folders, files, and consent releases). Browser-safe, zero React/server imports.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Tone } from '../base/model.ts'

export type MediaShelf = 'product_originals' | 'shoot_raw' | 'shoot_final' | 'final_posts' | 'brand_assets' | 'brand_certs'
export type MediaScope = 'product' | 'multi_product' | 'brand' | 'ad' | 'customer_feedback' | 'category'
export type ConsentMethod = 'signed_doc' | 'message' | 'form'
export type ConsentUse = 'shop' | 'social' | 'ads' | 'web' | 'print' | 'review'

export interface Kept { /** The columns ("table/field") it was taken out of. Only the server writes it. */ cell?: string[]; id: string; name: string; folder: string | null; type: string; size: number; by: string; at: number; url?: string; star?: boolean; bin?: number
  /** A picture on the shelf of these products (`goods/pics.ts`). */ shows?: string[]; /** What its bytes were before they were made smaller, as SHA-256: the same picture is kept once. */ print?: string; wide?: number; high?: number
  /** How it looks, measured when it was brought (`goods/look.ts`): the colour it stands on, all of one colour (`plain`), a logo or words in a corner (`mark`), not sharp at the size it is shown (`soft`), its white put right (`white`). */ look?: { ground: string; accent?: string; cut?: true; plain?: true; mark?: true; soft?: true; white?: true }
  /** Which of the versions of one picture this is; `of`: the first one's id. `old`: another stands in its place. */ version?: { of: string; n: number; old?: true }
  /** Media library shelf, purpose scope, external post metadata and brand inheritance (`files/shelves.ts`). */
  shelf?: MediaShelf; scope?: MediaScope; source?: 'catalogue' | 'upload' | 'link'; channel?: string; postedOn?: string; brand?: string; campaign?: string; category?: string
  /** The paper of some money: "bill/id", "payment/id", "buy/id", "fleetCost/id", or a film of oneself: "practice/id", or a restricted consent form: "consent/id". Whoever sees that sees it. */ of?: string }
export interface Folder { id: string; name: string; parent: string | null; tone: Tone }

/** Who agreed to appear in a picture, video or review, for which uses, and until when. Never holds phone/email/address; the signed form stays in a restricted file (`of: 'consent/<id>'`). */
export interface Consent {
  id: string
  /** Neutral label for staff (e.g. "Release #14 — Summer shoot"). */
  who: string
  method: ConsentMethod
  /** Restricted release file id (`file` with `of: 'consent/<id>'`). Multiple consents may share one form. */
  fileId?: string
  /** Allowed uses (shop, social, ads, web, print, review). */
  uses: ConsentUse[]
  /** Inclusive last valid day (`YYYY-MM-DD`). Omitted = no fixed end date. */
  until?: string
  /** Covered refs: `file:<id>`, `clip:<id>`, or `order:<id>` (customer review). */
  items: string[]
  by: string
  at: number
  /** Set when consent is taken back; record stays for audit. */
  withdrawn?: { at: number; by: string; why?: string }
}

export const files = defineModuleKinds({
  id: 'files',
  page: { part: 'files', group: 'keep', sideGroup: 'keep', after: 'docs' },
  finds: true,
  source: ({ raw }) => ({
    readPaperWords: (paper) => raw('/modules/files/words', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: paper }),
    translateNames: (names) => raw('/modules/files/translate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ names }) }),
  }),
  kinds: {
    kitchenpin: kind<import('../kitchen/api.ts').Pin>(null),
    file: kind<Kept>('files', { href: (id) => to('files', id) }),
    folder: kind<Folder>('files'),
    consent: kind<Consent>('files', { href: (id) => to('files', 'consent', id) }),
  },
})

declare module '../base/kind.ts' {
  interface SourceFields {
    /** The words on a photo or a PDF, read by the server itself (`buying-papers/door.ts`). */ readPaperWords?(paper: Blob): Promise<Response>
    /** Names in the language of the house, by a model on the server's own machine. */ translateNames?(names: string[]): Promise<Response>
  }
  interface HouseFields {
    /** Days before a consent release expires to surface a PII-free notice (`files/consent.ts`). Default 14, range 1..90. */ consentNoticeDays?: number
    /** Which media shelves are required for each product or client job (`files/shelves.ts`). */ requiredShelves?: { product?: MediaShelf[]; job?: MediaShelf[] }
  }
}
