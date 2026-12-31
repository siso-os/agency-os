// origin: siso build. What Targets keeps (`posttarget`, `clientpost`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** So many posts a month for one client on one of their accounts (`post-views/`). `zone` is where the month begins and ends. `week` is a goal beside it, `day` the most posts a day before the app asks. */
export interface PostTarget { id: string; client: string; account: string; month: string; zone: string; many: number; week?: number; day?: number; forms?: string[]; words?: string; changed: number; by: string; at: number }
/** A post for a client. It counts once it is out, with its link, and somebody else has looked at it, or its views were read on that account. */
export interface ClientPost { id: string; client: string; account: string; form: string; words: string; state: 'draft' | 'scheduled' | 'published' | 'retracted'; post?: string; link?: string; on?: number; checked?: { by: string; at: number }; by: string; at: number }

export const targets = defineModuleKinds({
  id: 'targets',
  page: { few: true, group: 'push', after: 'post-views' },
  kinds: {
    posttarget: kind<PostTarget>('marketing', { href: (id) => to('targets', id) }),
    clientpost: kind<ClientPost>('marketing', { href: () => to('targets', 'posts'), name: (one) => one.words }),
  },
})
