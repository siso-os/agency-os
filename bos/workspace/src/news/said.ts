// origin: siso build. Words, history, worth, walls and role rules for letters to readers. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { news } from './kinds.ts'

export const line: PageLine = { en: 'Letters by mail to everybody who asked for them', vi: 'Thư gửi qua email cho những người đã đăng ký nhận' }

export const said: SaidFor<typeof news> = {
  reader: {
    worth: 'any',
    reach: 'customers',
    says: 'no',
    wall: 'open',
    where: () => ({ path: 'news/readers', of: 'reader', item: '' }),
    told: {
      en: {
        new: 'Added {name} as a reader|Add {name} as a reader|Added {n} readers|Add {n} readers',
        changed: 'Changed the reader {name}|Change the reader {name}|Changed {n} readers|Change {n} readers',
        left: 'Sends {name} no more letters|Send {name} no more letters|Sends {n} readers no more letters|Send {n} readers no more letters',
        gone: 'Took the reader {name} off|Take the reader {name} off|Took {n} readers off|Take {n} readers off',
      },
      vi: { new: 'Thêm người nhận thư {name}|Thêm {n} người nhận thư', changed: 'Sửa người nhận thư {name}|Sửa {n} người nhận thư', left: 'Ngừng gửi thư cho {name}|Ngừng gửi thư cho {n} người', gone: 'Bỏ người nhận thư {name}|Bỏ {n} người nhận thư' },
      about: (one, _id, here) => ({ name: one.name || one.email, where: '', at: '', href: here ? to('news', 'readers') : undefined }),
      says: (how, was, now) => (how === 'changed' && !was?.left && now?.left ? 'left' : undefined),
    },
  },
  newsletter: {
    worth: 'any',
    reach: 'pages',
    // It speaks for the house to everybody at once, and cannot be called back.
    opensUp: (was, now) => !!now.go && !was?.go,
    says: (was, now) => !!now && !!now.go !== !!was?.go,
    wall: 'open',
    where: (id) => ({ path: `news/${id}`, of: 'newsletter', item: id }),
    told: {
      en: {
        new: 'Began the letter {name}|Begin the letter {name}|Began {n} letters|Begin {n} letters',
        changed: 'Changed the letter {name}|Change the letter {name}|Changed {n} letters|Change {n} letters',
        sent: 'Sent the letter {name} to our readers|Send the letter {name} to our readers|Sent {n} letters to our readers|Send {n} letters to our readers',
        held: 'Held the letter {name} back|Hold the letter {name} back|Held {n} letters back|Hold {n} letters back',
        gone: 'Deleted the letter {name}|Delete the letter {name}|Deleted {n} letters|Delete {n} letters',
      },
      vi: { new: 'Viết thư {name}|Viết {n} thư', changed: 'Sửa thư {name}|Sửa {n} thư', sent: 'Gửi thư {name} cho người đọc|Gửi {n} thư cho người đọc', held: 'Giữ lại thư {name}|Giữ lại {n} thư', gone: 'Xoá thư {name}|Xoá {n} thư' },
      about: (one, id, here, box) => ({ name: Object.values(one.docs).map((doc) => (box.one('doc', doc) as { title?: string } | undefined)?.title).find(Boolean) || one.slug, where: '', at: '', href: here ? to('news', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && was && now && !!was.go !== !!now.go ? (now.go ? 'sent' : 'held') : undefined),
    },
  },
}
