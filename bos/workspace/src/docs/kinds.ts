// origin: siso build. Kinds and menu metadata for Docs. Browser-safe, zero React/server imports.
import { defineModuleKinds, kind, saidAt, to } from '../base/kind.ts'
import type { Took } from '../base/model.ts'

/** `at` is an address in here, "time/off"; `press` what stands on the button, in any language it may be shown in. */
export interface Shows { at: string; press?: string[] }
export interface Course { parts: string[]; asks: Quiz[] }
/** `right` is the place of the right answer among `options`; `part` the page that tells it. */
export interface Quiz { id: string; words: string; options: string[]; right: number; part?: string }
/** Two people wrote in one paragraph at the same moment. One of them stands in the page, the other's words wait here, by that paragraph. */
export type Also = Record<string, { by: string; at: number; block: unknown }>
/** How a quick capture arrived and where background reading stands. */
export type CaptureKind = 'type' | 'speak' | 'photo' | 'link' | 'file'
export type CaptureStatus = 'done' | 'pending' | 'reading' | 'failed'
export type SellingNoteKind = 'key_ban' | 'cau_hoi' | 'kinh_nghiem' | 'usp' | 'cong_thuc'
export interface SellingNote {
  /** Product row id this selling note belongs to. */
  row: string
  kind: SellingNoteKind
  /** Who marked this note useful ("hữu ích"), and when (never the writer). */
  votes: Record<string, number>
  /** Hidden notes stay for audit and count reconciliation instead of being deleted. */
  hiddenBy?: string
  hiddenAt?: number
}
export interface CaptureMeta {
  kind: CaptureKind
  status: CaptureStatus
  fileId?: string
  fileName?: string
  mime?: string
  size?: number
  sourceUrl?: string
  extracted?: string
  readHow?: string
  readAt?: number
  error?: string
  retryCount?: number
}
/** A page of writing. Pages sit inside pages. */
export interface Doc { took?: Took; id: string; parent: string | null; order: number; title: string; icon?: string
  /** A drawn ground (backdrops), a picture of the kit, or an address. */
  cover?: string; coverAt?: number
  /** The writing, as the editor keeps it. */
  body: unknown[]
  by: string; at: number; made: number; star?: boolean; wide?: boolean; locked?: boolean; bin?: number
  /** Quick capture origin and extracted searchable text (photo OCR, speech transcript, link text, file words). */
  capture?: CaptureMeta
  /** Imported knowledge space container (distinguishes spaces from pages for exact reconciliation). */
  space?: true
  /** Latest version number carried over from an older wiki. */
  version?: number
  /** Total raw read-mark rows carried over (including older versions) when reconciling migration counts. */
  readsCount?: number
  /** Product selling note attached to a product row (shared across Knowledge and the product page). */
  selling?: SellingNote
  /** Closed to outside AI assistants (pages holding cost, buying price, debt, customer data, or supplier contact). */
  noAi?: boolean
  /** Whoever looks after it, when that is not who wrote it: it was handed over. */
  keeper?: string
  /** Only these people see it, and what is inside it (`base/seen.ts`). Not even an owner does. */
  only?: string[]
  /** Everybody should read it, as it was at this moment. `seen` is who said so, and when. */
  must?: number; seen?: Record<string, number>
  /** Of those who may read it, only these write in it and in what is inside it. An owner who sees it always may. */
  pen?: string[]
  /** Shared by name with somebody whose role shows only what is shared with them. Everybody else reads it as before. */
  with?: string[]
  /** People lowered from the page's general access without turning the page into a closed list. */
  less?: Record<string, 'read' | 'none'>
  /** One of the pages that say how things are done here: for the team of this name, or empty for everybody (`ways/ways.ts`). */
  way?: string
  /** The page of this app it is about, and what is pressed there: shown to whoever asks how it is done (`ways/answer.ts`). `asked`: other ways to ask for it. */
  shows?: Shows; asked?: string[]
  /** It is a short course: these pages in this order, then the questions. */
  course?: Course
  /** The ready guide it was made from, a sign of its words then, and the moment they were put in. */
  guide?: { id: string; sign: string; at: number }
  /** The day it has to be looked at again ("2026-12-23") by whoever keeps it, and in how many months after that. `by` last said it is right. */
  look?: { every: number; next: string; by: string; at: number }
  /** Put on the shelf, with what is inside it: out of the way, still there to read and to link to. */
  shelf?: number
  /** Who opened it, and when they last did. Kept once a day. */
  opened?: Record<string, number>
  /** The version it was put back to, by its moment (`docs/past.ts`). */
  back?: number
  also?: Also
  /** Open to anybody with the link, until a day. Only a server can show it (`server/web.ts`). */
  web?: { key: string; until?: string; by: string; at: number } }
/** A page as it stood before somebody began to write in it. `who` wrote from then on, for a while; `had` is who left it so, and when. A block
 *  that is the same in the version after this one is only its id. */
export interface Past { id: string; doc: string; at: number; who: string[]; had: { by: string; at: number }; title: string; body: unknown[]; deeds?: string[]; /** It was put back to how it was at that moment. */ back?: number }

export const docs = defineModuleKinds({
  id: 'docs',
  page: { part: 'docs', group: 'keep', sideGroup: 'keep', after: '^' },
  asks: true,
  finds: true,
  kinds: {
    doc: kind<Doc>('docs', { href: (id, _box, at) => saidAt(to('docs', id), at), name: (one) => one.title }),
    past: kind<Past>('docs'),
  },
})
