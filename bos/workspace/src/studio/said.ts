// origin: siso build. Words, history, worth, walls and role rules for Studio. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { studio } from './kinds.ts'

const same = (a: unknown, z: unknown) => JSON.stringify(a ?? null) === JSON.stringify(z ?? null)

export const line: PageLine = {
  en: 'Films and pictures, from idea to out',
  vi: 'Phim và ảnh, từ ý tưởng đến khi đăng',
}

export const said: SaidFor<typeof studio> = {
  clip: {
    worth: 'free',
    reach: 'pages',
    // A review or upload link for people outside is for a person to open.
    opensUp: (was, now) => (!!now.share && !same(now.share, was?.share)) || (!!now.upload && !same(now.upload, was?.upload)),
    says: (was, now) => !!now && ((was?.state !== now.state && (now.state === 'ready' || now.state === 'out')) || !same(was?.approvals, now.approvals) || !same(was?.share, now.share) || !same(was?.upload, now.upload)),
    wall: (one, { row }) => one.for?.of === 'row' && row(one.for.id),
    told: {
      en: {
        new: 'Added {name} to Studio|Add {name} to Studio|Added {n} pieces to Studio|Add {n} pieces to Studio',
        changed: 'Updated {name}|Update {name}|Updated {n} pieces in Studio|Update {n} pieces in Studio',
        gone: 'Removed {name} from Studio|Remove {name} from Studio|Removed {n} pieces from Studio|Remove {n} pieces from Studio',
      },
      vi: {
        new: 'Thêm {name} vào Phòng dựng|Thêm {n} bài dựng',
        changed: 'Cập nhật {name}|Cập nhật {n} bài dựng',
        gone: 'Gỡ {name} khỏi Phòng dựng|Gỡ {n} bài dựng',
      },
      about: (one, id, here) => ({ name: one.title || '…', where: '', at: id, href: here ? to('studio', id) : undefined }),
    },
  },
}
