// origin: siso build. Words, history, worth, walls and role rules for Found. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { found } from './kinds.ts'

export const line: PageLine = {
  en: 'Who finds the shop, and what to put right',
  vi: 'Khách tìm ra cửa hàng thế nào, cần sửa gì',
}

export const said: SaidFor<typeof found> = {
  phrase: {
    worth: 'any',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Wants to be found for {name}|Follow the words {name}|Follows {n} words to be found for|Follow {n} words to be found for',
        changed: 'Wrote down where we stand for {name}|Write down where we stand for {name}|Wrote down where we stand for {n} words|Write down where we stand for {n} words',
        gone: 'Stopped following {name}|Stop following {name}|Stopped following {n} words|Stop following {n} words',
      },
      vi: {
        new: 'Theo dõi từ khoá {name}|Theo dõi {n} từ khoá',
        changed: 'Ghi thứ hạng của {name}|Ghi thứ hạng của {n} từ khoá',
        gone: 'Thôi theo dõi {name}|Thôi theo dõi {n} từ khoá',
      },
      about: (one, id, here) => ({ name: one.words, where: '', at: '', href: here ? to('found', 'words', id) : undefined }),
    },
  },
  moved: {
    worth: 'any',
    reach: 'setup',
    opensUp: () => true,
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'The old address {name} leads on|Lead the old address {name} on|{n} old addresses lead on|Lead {n} old addresses on',
        changed: 'Changed where {name} leads|Change where {name} leads|Changed where {n} old addresses lead|Change where {n} old addresses lead',
        gone: 'Took away the old address {name}|Take away the old address {name}|Took away {n} old addresses|Take away {n} old addresses',
      },
      vi: {
        new: 'Chuyển địa chỉ cũ {name}|Chuyển {n} địa chỉ cũ',
        changed: 'Đổi nơi {name} dẫn tới|Đổi nơi {n} địa chỉ cũ dẫn tới',
        gone: 'Bỏ địa chỉ cũ {name}|Bỏ {n} địa chỉ cũ',
      },
      about: (one) => ({ name: one.from, where: '', at: '', href: to('found', 'old') }),
    },
  },
  leaf: {
    worth: 'any',
    reach: 'pages',
    opensUp: (_was, now) => !!now.on,
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Made the page {name} for the shop|Make the page {name} for the shop|Made {n} pages for the shop|Make {n} pages for the shop',
        changed: 'Changed the page {name} in the shop|Change the page {name} in the shop|Changed {n} pages in the shop|Change {n} pages in the shop',
        gone: 'Took the page {name} out of the shop|Take the page {name} out of the shop|Took {n} pages out of the shop|Take {n} pages out of the shop',
      },
      vi: {
        new: 'Tạo trang {name} cho cửa hàng|Tạo {n} trang cho cửa hàng',
        changed: 'Sửa trang {name} trong cửa hàng|Sửa {n} trang trong cửa hàng',
        gone: 'Bỏ trang {name} khỏi cửa hàng|Bỏ {n} trang khỏi cửa hàng',
      },
      about: (one, id, here, box) => ({ name: Object.values(one.docs).map((docId) => (box.one('doc', docId) as { title?: string } | undefined)?.title).find(Boolean) ?? one.slug, where: '', at: '', href: here ? to('found', 'page', id) : undefined }),
    },
  },
  heading: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Wrote what is read of a page when somebody looks for it|Write what is read of a page when somebody looks for it|Wrote it for {n} pages|Write it for {n} pages',
        changed: 'Changed what is read of a page when somebody looks for it|Change what is read of a page when somebody looks for it|Changed it for {n} pages|Change it for {n} pages',
        gone: 'A page is read as it stands again|Let a page be read as it stands|{n} pages are read as they stand again|Let {n} pages be read as they stand',
      },
      vi: {
        new: 'Viết tiêu đề tìm kiếm cho một trang|Viết tiêu đề tìm kiếm cho {n} trang',
        changed: 'Sửa tiêu đề tìm kiếm của một trang|Sửa tiêu đề tìm kiếm của {n} trang',
        gone: 'Bỏ tiêu đề tìm kiếm riêng của một trang|Bỏ tiêu đề tìm kiếm riêng của {n} trang',
      },
      about: () => ({ name: '', where: '', at: '', href: to('found') }),
    },
  },
}
