// origin: siso build. The words of Post views, in both languages.
import { words } from '../base/words.ts'
import type { ConnectedAccountStatus, PostViewsErrorCode, SocialPlatform } from './model.ts'

export const NAMES: Record<SocialPlatform, string> = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', linkedin: 'LinkedIn', facebook: 'Facebook', threads: 'Threads' }
export const useT = words(
  {
    title: 'Post views', tabPosts: 'Posts', tabAccounts: 'Accounts', addReading: 'Add views', addAccount: 'Add an account',
    empty: 'No accounts yet', emptyLine: 'Add an account of a client, then write down or paste what each post was seen. The month adds itself up.', noViews: 'Nothing was read in this month', noViewsLine: 'Add what stands under each post now.', noClients: 'No clients yet', noClientsLine: 'Add a customer first: an account always belongs to one.',
    views: 'views', viewsIn: 'views in {month}', likes: 'likes', comments: 'comments', shares: 'shares', post: 'Post', account: 'Account', gained: 'Views', readings: '{n} reading|{n} readings', liked: 'Likes', read: 'Last read', never: 'Never',
    platform: 'Where', handle: 'Name of the account', handleHelp: 'As it stands there, like @studio.name.', client: 'Client', state: 'State', connected: 'Counting', paused: 'Resting', disconnected: 'Ended', pause: 'Let it rest', resume: 'Count again', end: 'End it', stale: 'Not read for a week',
    one: 'One post', many: 'Paste a list', link: 'Link to the post', linkHelp: 'Or its number there.', viewsLabel: 'Views', likesLabel: 'Likes', commentsLabel: 'Comments', sharesLabel: 'Shares', published: 'Day it went out',
    paste: 'One post on each line', pasteHelp: 'Link, views, likes, comments, shares, day it went out. Straight from a spreadsheet works too.', save: 'Write it down', saveMany: 'Take in {n} post|Take in {n} posts', needs: 'Pick the account and say how many views.', bad: 'Line {n} is not clear yet.', saved: 'Written down', add: 'Add it', accountNeeds: 'Pick the client and write the name of the account.',
  },
  {
    title: 'Lượt xem bài', tabPosts: 'Bài đăng', tabAccounts: 'Tài khoản', addReading: 'Thêm lượt xem', addAccount: 'Thêm tài khoản',
    empty: 'Chưa có tài khoản nào', emptyLine: 'Thêm tài khoản của khách, rồi ghi hoặc dán lượt xem từng bài. Tổng của tháng tự cộng.', noViews: 'Tháng này chưa ghi lượt xem', noViewsLine: 'Hãy ghi con số đang hiện dưới mỗi bài.', noClients: 'Chưa có khách hàng', noClientsLine: 'Hãy thêm khách trước: mỗi tài khoản luôn thuộc về một khách.',
    views: 'lượt xem', viewsIn: 'lượt xem trong {month}', likes: 'lượt thích', comments: 'bình luận', shares: 'lượt chia sẻ', post: 'Bài đăng', account: 'Tài khoản', gained: 'Lượt xem', readings: 'Đã ghi {n} lần|Đã ghi {n} lần', liked: 'Lượt thích', read: 'Ghi lần cuối', never: 'Chưa ghi',
    platform: 'Ở đâu', handle: 'Tên tài khoản', handleHelp: 'Viết đúng như trên đó, ví dụ @studio.name.', client: 'Khách hàng', state: 'Trạng thái', connected: 'Đang tính', paused: 'Tạm nghỉ', disconnected: 'Đã dừng', pause: 'Cho tạm nghỉ', resume: 'Tính tiếp', end: 'Dừng hẳn', stale: 'Một tuần chưa ghi',
    one: 'Một bài', many: 'Dán danh sách', link: 'Đường dẫn bài đăng', linkHelp: 'Hoặc mã của bài ở đó.', viewsLabel: 'Lượt xem', likesLabel: 'Lượt thích', commentsLabel: 'Bình luận', sharesLabel: 'Chia sẻ', published: 'Ngày đăng',
    paste: 'Mỗi bài một dòng', pasteHelp: 'Đường dẫn, lượt xem, lượt thích, bình luận, chia sẻ, ngày đăng. Dán thẳng từ bảng tính cũng được.', save: 'Ghi lại', saveMany: 'Nhận {n} bài|Nhận {n} bài', needs: 'Chọn tài khoản và ghi số lượt xem.', bad: 'Dòng {n} chưa rõ.', saved: 'Đã ghi', add: 'Thêm vào', accountNeeds: 'Chọn khách và ghi tên tài khoản.',
  },
)
export const STATE_TONE = { connected: 'ok', paused: 'warn', disconnected: 'quiet' } as const satisfies Record<ConnectedAccountStatus, string>

const EN: Partial<Record<PostViewsErrorCode, string>> = { NON_MONOTONIC_VIEWS: 'That is fewer views than were read before. Look at the number again.', CONFLICTING_SNAPSHOT: 'This post was read at that moment already.', ACCOUNT_DISCONNECTED: 'That account is not counted any more.', CROSS_CLIENT_ACCOUNT_FORBIDDEN: 'That account belongs to another client.', DUPLICATE_ACCOUNT_ID: 'That account is here already.', INVALID_CLOCK: 'A post cannot be read before it went out.', INVALID_METRICS: 'Write whole numbers, without words.' }
const VI: Partial<Record<PostViewsErrorCode, string>> = { NON_MONOTONIC_VIEWS: 'Số này ít hơn lần ghi trước. Hãy xem lại.', CONFLICTING_SNAPSHOT: 'Bài này đã được ghi vào lúc đó.', ACCOUNT_DISCONNECTED: 'Tài khoản này không còn được tính.', CROSS_CLIENT_ACCOUNT_FORBIDDEN: 'Tài khoản này thuộc khách khác.', DUPLICATE_ACCOUNT_ID: 'Tài khoản này đã có.', INVALID_CLOCK: 'Không thể ghi lượt xem trước khi bài được đăng.', INVALID_METRICS: 'Hãy ghi số nguyên, không kèm chữ.' }
export const wrongSays = (code: PostViewsErrorCode, vi: boolean) => (vi ? VI : EN)[code] ?? (vi ? 'Còn chỗ chưa điền đúng. Hãy xem lại.' : 'Something is not filled in right. Look at it again.')
