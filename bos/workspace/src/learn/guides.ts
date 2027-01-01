// origin: siso build. Single page-aware help resolver: at most 5 plain lines per page plus matching short film.
import type { Lang } from '../base/kind.ts'
import { guideEn, guideVi } from '../every-page/api.ts'
import { filmBase, filmForPage, type HelpFilm } from './films.ts'

export const MAX_GUIDE_LINES = 5

export interface PageHelp {
  pageId: string
  lines: string[]
  film?: HelpFilm
}

const EXTRA_VI: Record<string, string[]> = {
  door: [
    'Mở liên kết đăng nhập riêng được gửi cho bạn.',
    'Không dùng chung mật khẩu hay liên kết của người khác.',
    'Lần đầu vào, mở mục “Tuần đầu của bạn” trên Trang chủ.',
    'Nếu liên kết hết hạn, nhờ chủ tạo liên kết mới.',
  ],
  docs: [
    'Gõ để tìm ghi chú, tài liệu công ty, sổ tay và tệp có sẵn.',
    'Mỗi ghi chú chọn một mức xem: chỉ mình tôi, theo vị trí, hoặc mọi người.',
    'Bấm nút + để lưu nhanh chữ, giọng nói, ảnh, liên kết hoặc tệp.',
  ],
  agents: [
    'Viết việc cần làm bằng bốn dòng: mục tiêu, dữ liệu dùng, giới hạn, dấu hiệu xong.',
    'Đặt mức chi mỗi tháng trước khi giao việc định kỳ.',
    'Việc chi tiền, nhắn khách hoặc xoá dữ liệu luôn hỏi bạn trước.',
    'Thấy sai thì bấm “Dừng tất cả” hoặc tắt riêng trợ lý đó.',
  ],
  paper: [
    'Báo sáng tóm tắt chuyện hôm qua và việc cần bạn hôm nay.',
    'Bấm vào từng mục để mở thẳng trang cần xử lý.',
    'Xem mục “Bạn đã lưu gì hôm qua” để nhớ lại ghi chú mới.',
  ],
}

const EXTRA_EN: Record<string, string[]> = {
  door: [
    'Open the personal sign-in link sent to you.',
    'Do not share your sign-in link with anyone else.',
    'On your first day, follow “Your first week” on Home.',
    'If a link expires, ask the owner for a new one.',
  ],
  docs: [
    'Search across your notes, company pages, handbook, and files.',
    'Pick who sees each note: only me, chosen positions, or everyone.',
    'Tap + to capture text, voice, photo, link, or file.',
  ],
  agents: [
    'Write jobs in four lines: goal, data, limit, and done check.',
    'Set a monthly spending limit before running repeat work.',
    'Money out, customer messages, and deletes ask you first.',
    'If something looks wrong, stop all or switch that agent off.',
  ],
  paper: [
    'The morning summary covers yesterday and what needs you today.',
    'Tap any item to jump straight to that screen.',
    'Check what you saved yesterday at the bottom.',
  ],
}

function fallbackLines(lang: Lang): string[] {
  return lang === 'vi'
    ? [
        'Xem thông tin chính ở đầu trang và bấm vào từng dòng để mở chi tiết.',
        'Dùng ô Tìm để chuyển nhanh sang trang hoặc sản phẩm khác.',
        'Nếu làm nhầm, bấm Hoàn tác ngay hoặc mở lại mục này để xem hướng dẫn.',
      ]
    : [
        'Read the main summary at the top and tap any row to open details.',
        'Use Search to jump quickly to another page or product.',
        'If you make a mistake, tap Undo right away.',
      ]
}

export function guideForPage(pageId: string, lang: Lang = 'vi', base: string | null = filmBase()): PageHelp {
  const key = (pageId || 'home').trim().toLowerCase()
  const extra = lang === 'vi' ? EXTRA_VI : EXTRA_EN
  const table: Record<string, readonly string[]> = lang === 'vi' ? guideVi : guideEn
  const raw = extra[key] ?? table[key] ?? fallbackLines(lang)
  const lines = raw.map((line) => line.trim()).filter(Boolean).slice(0, MAX_GUIDE_LINES)
  const film = filmForPage(key, base, lang)
  return { pageId: key, lines, ...(film ? { film } : {}) }
}
