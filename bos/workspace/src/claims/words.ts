// origin: siso build. The words of Sale claims, in both languages.
import { words } from '../base/words.ts'
import type { ClaimRecord } from './kinds.ts'
import type { ClaimErrorCode } from './model.ts'

export const useT = words(
  {
    title: 'Sale claims', add: 'New claim', open: 'Open', all: 'All', view: 'What to show', none: 'No claims like that', showAll: 'Show all',
    empty: 'No claims yet', emptyLine: 'Sold something outside this app? Send a photo of the sale, and whoever leads you says yes before it is paid.',
    toPay: 'agreed, waiting to be paid', waits: 'wait for a yes', agreed: 'to pay out', done: 'paid out', refused: 'turned down',
    sale: 'Sale', who: 'Claimed by', amount: 'Amount', state: 'State', soldOn: 'Sold on', sent: 'Sent',
    submitted: 'Waits for a yes', approved: 'To pay out', rejected: 'Turned down', paid: 'Paid out',
    channel: 'Where it was sold', channelHelp: 'A market stall, a marketplace, a fair.', ref: 'Its number or name there', words: 'What was sold', photos: 'Photo of the sale', photosHelp: 'A receipt, a chat or the payment. At least one.', pick: 'Add a photo', drop: 'Take this photo out',
    send: 'Send the claim', needs: 'Add where, its number, what was sold, the amount and a photo.', sentToast: 'Claim sent', off: 'Photos cannot be kept here right now.', badPhoto: 'That picture could not be read. Try another one.',
    yes: 'Agree', no: 'Turn down', why: 'Why not', whyNeeds: 'Say why, so they can put it right.', payRef: 'Payment reference', payRefHelp: 'The number of the transfer, so nobody pays it twice.', pay: 'Record the payout', note: 'Note',
    said: 'Agreed by {who}, {when}', saidNo: 'Turned down by {who}, {when}', paidBy: 'Paid by {who}, {when}. Reference {ref}', reason: 'Reason: {why}', counted: 'Stands in the revenue share of {who}', billed: 'Billed in the revenue share of {who}',
    ownWaits: 'Somebody else has to say yes to your own claim.', staffWaits: 'Whoever leads the team says yes to this.', payWaits: 'Whoever pays wages records the payout.', ownPay: 'Somebody else has to pay out your own claim.', inPay: 'It is on the pay for {m}, and paid with it.',
    gone: 'This claim is not here', back: 'Back to sale claims',
  },
  {
    title: 'Đơn bán ngoài', add: 'Gửi đơn mới', open: 'Đang mở', all: 'Tất cả', view: 'Xem những gì', none: 'Không có đơn nào như vậy', showAll: 'Xem tất cả',
    empty: 'Chưa có đơn nào', emptyLine: 'Bạn bán được hàng ở nơi khác? Gửi ảnh đơn bán, người phụ trách duyệt rồi mới chi trả.',
    toPay: 'đã duyệt, chờ chi trả', waits: 'chờ duyệt', agreed: 'chờ chi trả', done: 'đã chi trả', refused: 'bị từ chối',
    sale: 'Đơn bán', who: 'Người gửi', amount: 'Số tiền', state: 'Trạng thái', soldOn: 'Ngày bán', sent: 'Ngày gửi',
    submitted: 'Chờ duyệt', approved: 'Chờ chi trả', rejected: 'Bị từ chối', paid: 'Đã chi trả',
    channel: 'Bán ở đâu', channelHelp: 'Hội chợ, sàn thương mại, quầy bên ngoài.', ref: 'Mã hoặc tên đơn ở đó', words: 'Đã bán gì', photos: 'Ảnh đơn bán', photosHelp: 'Hoá đơn, đoạn chat hoặc ảnh chuyển khoản. Cần ít nhất một ảnh.', pick: 'Thêm ảnh', drop: 'Bỏ ảnh này',
    send: 'Gửi đơn', needs: 'Điền nơi bán, mã đơn, món đã bán, số tiền và một ảnh.', sentToast: 'Đã gửi đơn', off: 'Hiện chưa lưu được ảnh ở đây.', badPhoto: 'Không đọc được ảnh này. Hãy thử ảnh khác.',
    yes: 'Duyệt', no: 'Từ chối', why: 'Lý do từ chối', whyNeeds: 'Ghi lý do để người gửi sửa lại.', payRef: 'Mã chuyển khoản', payRefHelp: 'Mã của lần chuyển tiền, để không ai trả hai lần.', pay: 'Ghi nhận đã chi', note: 'Ghi chú',
    said: '{who} duyệt, {when}', saidNo: '{who} từ chối, {when}', paidBy: '{who} chi trả, {when}. Mã {ref}', reason: 'Lý do: {why}', counted: 'Nằm trong phần chia doanh thu của {who}', billed: 'Đã lên hoá đơn chia doanh thu của {who}',
    ownWaits: 'Đơn của bạn phải do người khác duyệt.', staffWaits: 'Người phụ trách nhóm sẽ duyệt đơn này.', payWaits: 'Người trả lương sẽ ghi nhận khoản chi.', ownPay: 'Đơn của bạn phải do người khác chi trả.', inPay: 'Đơn này nằm trong lương tháng {m} và được trả cùng lương.',
    gone: 'Không có đơn này', back: 'Về danh sách đơn bán ngoài',
  },
)
export const TONE_OF = { submitted: 'warn', approved: 'info', rejected: 'quiet', paid: 'ok' } as const satisfies Record<ClaimRecord['state'], string>

const EN: Partial<Record<ClaimErrorCode, string>> = {
  PROOF_REQUIRED: 'A claim needs at least one photo.', INVALID_PROOF_MIME: 'Send a photo, not another kind of file.', PROOF_TOO_LARGE: 'That photo is too large.', DUPLICATE_EXTERNAL_SALE: 'Somebody has already claimed that sale.', SELF_APPROVAL_FORBIDDEN: 'Somebody else has to say yes to your own claim.',
  SELF_PAYOUT_FORBIDDEN: 'Somebody else has to pay out your own claim.', PAYOUT_REQUIRES_APPROVAL: 'It cannot be paid out before somebody said yes to it.', ALREADY_PAID: 'It was paid out already.', DUPLICATE_PAYOUT_REFERENCE: 'That payment reference already stands on another claim.', UNAUTHORIZED_ACTOR: 'Your role does not let you do that.', INVALID_CLOCK: 'The day of the sale cannot be in the future.', REASON_REQUIRED: 'Say why first.', INVALID_STATE_TRANSITION: 'Somebody was quicker. Look again.',
}
const VI: Partial<Record<ClaimErrorCode, string>> = {
  PROOF_REQUIRED: 'Đơn cần ít nhất một ảnh.', INVALID_PROOF_MIME: 'Hãy gửi ảnh, không gửi loại tệp khác.', PROOF_TOO_LARGE: 'Ảnh này quá lớn.', DUPLICATE_EXTERNAL_SALE: 'Đã có người gửi đơn bán này.', SELF_APPROVAL_FORBIDDEN: 'Đơn của bạn phải do người khác duyệt.',
  SELF_PAYOUT_FORBIDDEN: 'Đơn của bạn phải do người khác chi trả.', PAYOUT_REQUIRES_APPROVAL: 'Chưa duyệt thì chưa chi trả được.', ALREADY_PAID: 'Đơn này đã chi trả rồi.', DUPLICATE_PAYOUT_REFERENCE: 'Mã chuyển khoản này đã dùng cho đơn khác.', UNAUTHORIZED_ACTOR: 'Vai trò của bạn không cho phép việc này.', INVALID_CLOCK: 'Ngày bán không thể ở tương lai.', REASON_REQUIRED: 'Hãy ghi lý do trước.', INVALID_STATE_TRANSITION: 'Có người vừa xử lý đơn này. Hãy xem lại.',
}
export const wrongSays = (code: ClaimErrorCode, vi: boolean) => (vi ? VI : EN)[code] ?? (vi ? 'Còn chỗ chưa điền đúng. Hãy xem lại.' : 'Something is not filled in right. Look at it again.')
