// origin: siso build. Letters to everybody who asked for them, and who those are. A letter is written in Docs; what stands here is whom it goes to, when a person said
// it may go, and what came of it. Browser-safe, zero React/server imports.
import { defineModuleKinds, kind, to, type Lang } from '../base/kind.ts'

/** Which of the readers: everybody, or by what they bought (`customers/stage.ts`). */
export const WHOM = ['all', 'never', 'bought', 'again', 'quiet'] as const
export type Whom = (typeof WHOM)[number]

/** Somebody who wants our letters. `yes`: they pressed the link in the first mail, or told one of us. Without it nothing goes to them. */
export interface Reader {
  id: string; email: string; name?: string; lang: Lang
  how: 'web' | 'order' | 'hand'
  yes?: number; left?: number
  by: string; at: number
}
export interface Newsletter {
  id: string; docs: Partial<Record<Lang, string>>
  /** A second line for the envelope: half of them get it, and we see which one was opened up more. */ other?: Partial<Record<Lang, string>>
  whom: Whom
  /** Where it can be read on the web once it is out. */ slug: string
  /** A person said it may go, and from when. */ go?: { at: number; by: string }
  /** "Send me one": the server mails it to whoever asked, and says here how that went. */ try?: { at: number; by: string; went?: number; not?: 'address' | 'stopped' }
  /** `many`: so many it goes to. `sent`: so many are on their way. Only the server writes this and what follows. */ out?: { at: number; many: number; sent: number; done?: number }
  /** So many people pressed something in it, by envelope line; what they pressed; how many left over it. Nobody is named. */ came?: { people: [number, number]; links: { to: string; n: number }[]; left?: number }
  by: string; at: number
}

export const news = defineModuleKinds({
  id: 'news',
  page: { few: true, part: 'marketing', group: 'push', sideGroup: 'push', after: 'marketing' },
  asks: true,
  finds: true,
  kinds: {
    reader: kind<Reader>('customers'),
    newsletter: kind<Newsletter>('marketing', { href: (id) => to('news', id), name: (one) => one.slug }),
  },
})
