// Browser and server use the same content checks. Files stay attachments, never page content.
import type { Goods } from './goods.ts'
export const MAX_GIFT_FILE = 10 * 1024 * 1024
export const CONSENT = 'gift-1'
export const cardOptions = ['none', 'standard', 'logo'] as const
export function giftProduct(goods: Goods, slug: string) {
  if (slug.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return
  return goods.products.find(one => one.slug === slug)?.name.slice(0, 120)
}
export function checkGiftFile(kind: string, name: string, bytes: Uint8Array, max: number) {
  if (!bytes.length || bytes.length > max) return 'size'
  const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase()
  if (!name.includes('.') || !name.trim() || /[\x00-\x1f/\\]/.test(name) || name.length > 180) return 'refused'
  const starts = (...values: number[]) => values.every((n, i) => bytes[i] === n)
  const pdf = starts(37, 80, 68, 70, 45)
  if (kind === 'logo') {
    if (ext === 'png') return starts(137, 80, 78, 71, 13, 10, 26, 10) ? 'image/png' : 'content'
    if (ext === 'pdf' || ext === 'ai') return pdf ? 'application/pdf' : ext === 'ai' && starts(37, 33, 80, 83) ? 'application/postscript' : 'content'
    return 'refused'
  }
  if (kind !== 'recipients') return 'refused'
  if (ext === 'xlsx') {
    if (!starts(80, 75, 3, 4)) return 'content'
    // Inspect the central directory and matching local headers without inflating uploaded data.
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const short = (at: number) => view.getUint16(at, true), long = (at: number) => view.getUint32(at, true)
    const text = new TextDecoder(), names = new Set<string>()
    let end = bytes.length - 22
    while (end >= 0 && end >= bytes.length - 65557 && long(end) !== 0x06054b50) end--
    if (end < 0 || end < bytes.length - 65557 || end + 22 + short(end + 20) !== bytes.length || short(end + 4) || short(end + 6)) return 'content'
    const start = long(end + 16)
    if (start + long(end + 12) !== end) return 'content'
    let pos = start, sheet = false
    for (let i = 0; i < short(end + 10); i++) {
      if (pos + 46 > end || long(pos) !== 0x02014b50 || (short(pos + 8) & 1)) return 'content'
      const size = short(pos + 28), local = long(pos + 42)
      const entry = text.decode(bytes.subarray(pos + 46, pos + 46 + size))
      if (local + 30 > start || long(local) !== 0x04034b50 || short(local + 26) !== size ||
          local + 30 + size + short(local + 28) + long(pos + 20) > start ||
          text.decode(bytes.subarray(local + 30, local + 30 + size)) !== entry ||
          names.has(entry) || /vbaProject\.bin|macrosheets\//i.test(entry)) return 'content'
      names.add(entry)
      if (/^xl\/worksheets\/[^/]+\.xml$/.test(entry)) sheet = true
      pos += 46 + size + short(pos + 30) + short(pos + 32)
    }
    if (pos !== end || !sheet || !names.has('xl/workbook.xml') || !names.has('[Content_Types].xml')) return 'content'
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  }
  if (ext !== 'csv') return 'refused'
  if (bytes.includes(0)) return 'content'
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim()
    if (!text || /^\s*(?:<|%PDF|%!PS)/i.test(text) || !/[,;\t]/.test(text.split(/\r?\n/, 1)[0]!)) return 'content'
    return 'text/csv'
  } catch { return 'content' }
}

export const giftWords = {
  en: {
    title: 'Company gift quote', intro: 'Tell us who the gifts are for. We’ll confirm availability and send a quote before you pay.',
    company: 'Company', name: 'Your name', email: 'Work email', phone: 'Phone', quantity: 'Number of gifts', budget: 'Budget and currency (optional)',
    model: 'Gift', delivery: 'Deliver by (optional)', note: 'Any special requests?', card: 'Gift card', none: 'No card', standard: 'Standard card', logo: 'Card with our logo',
    recipients: 'Recipient list', artwork: 'Company logo', files: 'Optional files, up to 10 MB each', template: 'Download recipient template',
    contact: 'You can contact me about this request.', privacy: 'I have permission to share these files for this quote.', marketing: 'Send me offers too (optional).',
    warning: 'You cannot recall a sent request. Contact us to cancel it.',
    send: 'Request a quote', sent: 'Request received. We’ll contact you about the quote.', copy: 'Copy summary for chat', copied: 'Summary copied',
    invalid: 'Check the required fields, consents and delivery date.', size: 'Choose a non-empty file up to 10 MB.',
    refused: 'Use CSV or XLSX for recipients and PNG, PDF or AI for logos. XLS and SVG are not accepted.',
    content: 'The file contents don’t match the format. Please export it again.', failed: 'Could not send. Try again later or copy your summary for chat.',
  },
  vi: {
    title: 'Báo giá quà tặng doanh nghiệp', intro: 'Cho chúng tôi biết bạn muốn tặng quà cho ai. Chúng tôi sẽ xác nhận hàng và gửi báo giá trước khi bạn thanh toán.',
    company: 'Công ty', name: 'Họ tên', email: 'Email công việc', phone: 'Điện thoại', quantity: 'Số phần quà', budget: 'Ngân sách và đơn vị tiền (không bắt buộc)',
    model: 'Mẫu quà', delivery: 'Ngày giao dự kiến (không bắt buộc)', note: 'Yêu cầu khác', card: 'Thiệp', none: 'Không thiệp', standard: 'Thiệp thường', logo: 'Thiệp có logo',
    recipients: 'Danh sách người nhận', artwork: 'Logo công ty', files: 'Tệp không bắt buộc, tối đa 10 MB mỗi tệp', template: 'Tải mẫu danh sách người nhận',
    contact: 'Tôi đồng ý được liên hệ về yêu cầu này.', privacy: 'Tôi có quyền chia sẻ các tệp này để nhận báo giá.', marketing: 'Tôi muốn nhận ưu đãi (không bắt buộc).',
    warning: 'Không thể thu hồi yêu cầu đã gửi. Hãy liên hệ để huỷ.',
    send: 'Yêu cầu báo giá', sent: 'Đã nhận yêu cầu. Chúng tôi sẽ liên hệ để báo giá.', copy: 'Sao chép nội dung để nhắn tin', copied: 'Đã sao chép',
    invalid: 'Kiểm tra thông tin bắt buộc, sự đồng ý và ngày giao.', size: 'Hãy chọn tệp có nội dung, tối đa 10 MB.',
    refused: 'Dùng CSV hoặc XLSX cho danh sách và PNG, PDF hoặc AI cho logo. Không nhận XLS và SVG.',
    content: 'Nội dung tệp không khớp định dạng. Vui lòng xuất lại tệp.', failed: 'Chưa gửi được. Vui lòng thử lại hoặc sao chép nội dung để nhắn tin.',
  },
}
