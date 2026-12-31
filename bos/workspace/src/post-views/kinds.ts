// origin: siso build. What Post views keeps (`viewaccount`, `viewsnap`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { ConnectedAccountStatus, SocialPlatform } from './model.ts'

/** An account of one client whose posts are counted. It belongs to that client for good. */
export interface ViewAccount { id: string; client: string; platform: SocialPlatform; handle: string; status: ConnectedAccountStatus; since: number; changed: number; by: string; at: number }
/** One reading of one post: what stood under it at `taken`. Never changed afterwards; a wrong one is taken out by an owner. `fixes`: the platform itself counted down, and an owner said so. */
export interface ViewSnap { id: string; client: string; account: string; post: string; link?: string; taken: number; published?: number; views: number; likes: number; comments: number; shares: number; fixes?: true; by: string; at: number }

export const postViews = defineModuleKinds({
  id: 'post-views',
  page: { few: true, group: 'push', after: 'studio' },
  kinds: {
    viewaccount: kind<ViewAccount>('marketing', { href: () => to('post-views', 'accounts'), name: (one) => one.handle }),
    viewsnap: kind<ViewSnap>('marketing', { href: () => to('post-views') }),
  },
})
