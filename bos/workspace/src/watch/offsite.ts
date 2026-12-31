// origin: siso build. Whether copies of the business arrive in another place: what may leave the server (a code and a time, nothing else), what is an alarm, and the words for it in both languages.
import type { Two } from '../keys/services.ts'

const CODES = ['NO_TARGET', 'OK', 'NO_SNAPSHOTS', 'EMPTY_SNAPSHOT', 'STALE', 'CHECK_STOPPED', 'STATUS_UNREADABLE', 'UNREACHABLE', 'PRUNE_OVERDUE', 'DISK_FULL', 'WRONG_KEY', 'DAMAGED', 'ERROR'] as const
export type OffsiteCode = (typeof CODES)[number]
export const OFFSITE_CODES: ReadonlySet<string> = new Set<OffsiteCode>(CODES)

/** What leaves the server for an owner's browser: a code, and when the copies were last seen well there. Never a path, a key, an address or a line somebody else wrote. */
export interface OffsiteSaid {
  restored?: number
  code: OffsiteCode
  at?: number
}

/** Kept on the server in `watch/offsite`: remembers whether copies had been arriving so an alarm fires only when they stop. */
export interface OffsiteKept extends OffsiteSaid {
  had?: boolean
}

/** What `ops/restore/read-offsite-status.mjs` reads out of the file the backup's own timer leaves. Its `line` is English and for whoever runs the server; here the words follow the code. */
export interface OffsiteRaw {
  retention?: string
  restored?: number
  ok: boolean
  code: string
  line?: string
  checkedAt?: string | null
}

export const OFFSITE_FAULT: Record<Exclude<OffsiteCode, 'OK' | 'NO_TARGET'>, Two> = {
  STALE: ['Copies stopped arriving at the other place', 'Bản sao ngoài máy chủ đã ngừng đến'],
  CHECK_STOPPED: ['Nobody looks after the copies any more', 'Không còn ai kiểm tra bản sao nữa'],
  STATUS_UNREADABLE: ['The note about the copies cannot be read', 'Không đọc được ghi chú về bản sao'],
  PRUNE_OVERDUE: ['Old copies are not cleared out any more', 'Bản sao cũ không còn được dọn'],
  DISK_FULL: ['The place where the copies go is nearly full', 'Nơi lưu bản sao gần đầy'],
  UNREACHABLE: ['Cannot reach the place where the copies go', 'Không thể kết nối tới nơi lưu bản sao ngoài máy chủ'],
  WRONG_KEY: ['The key to the copies is missing or wrong', 'Khoá bản sao ngoài máy chủ bị thiếu hoặc sai'],
  DAMAGED: ['A piece of the copy there is damaged', 'Một phần bản sao ngoài máy chủ bị hỏng'],
  EMPTY_SNAPSHOT: ['The newest copy there opened empty', 'Bản sao ngoài máy chủ mới nhất bị trống'],
  NO_SNAPSHOTS: ['The copies there are gone', 'Không còn thấy bản sao ngoài máy chủ nào'],
  ERROR: ['The check of the copy there did not work', 'Chưa kiểm tra được bản sao ngoài máy chủ'],
}

export const OFFSITE_NEXT: Record<Exclude<OffsiteCode, 'OK' | 'NO_TARGET'>, Two> = {
  STALE: ['Check that the backup timer is running on the server and run a fresh copy.', 'Kiểm tra bộ hẹn giờ sao lưu trên máy chủ vẫn chạy và tạo một bản sao mới.'],
  CHECK_STOPPED: ['Start the backup timers on the server again.', 'Bật lại các bộ hẹn giờ sao lưu trên máy chủ.'],
  STATUS_UNREADABLE: ['Look at the backup timers on the server: they write that note every five minutes.', 'Xem các bộ hẹn giờ sao lưu trên máy chủ: chúng ghi lại ghi chú này năm phút một lần.'],
  PRUNE_OVERDUE: ['Look at the daily clear-out on the server, or the place fills up.', 'Xem lượt dọn hằng ngày trên máy chủ, nếu không nơi lưu sẽ đầy.'],
  DISK_FULL: ['Give that place more room before copies stop.', 'Thêm chỗ cho nơi lưu trước khi bản sao ngừng.'],
  UNREACHABLE: ['Check the network and access to the other server, then try again.', 'Kiểm tra kết nối mạng và quyền truy cập tới máy chủ lưu trữ rồi thử lại.'],
  WRONG_KEY: ['Put the right backup key file back on the server before the next run.', 'Đặt lại đúng tệp khoá sao lưu trên máy chủ trước lần chạy tiếp theo.'],
  DAMAGED: ['Run a full backup check on the server and upload a fresh copy before trusting it.', 'Chạy kiểm tra toàn bộ bản sao trên máy chủ và tải lên bản sao mới trước khi tin dùng.'],
  EMPTY_SNAPSHOT: ['Check the data folder in the backup config and run a fresh copy.', 'Kiểm tra thư mục dữ liệu trong tệp cấu hình sao lưu và chạy bản sao mới.'],
  NO_SNAPSHOTS: ['Run a fresh copy and see that it arrives there.', 'Chạy một bản sao ngoài máy chủ mới và kiểm tra nơi lưu đã nhận được.'],
  ERROR: ['Check the backup config and server logs, then try again.', 'Kiểm tra tệp cấu hình sao lưu và nhật ký máy chủ rồi thử lại.'],
}

/** The two one-time commands to turn on encrypted off-server backups (never a default target). */
export const OFFSITE_SETUP_INIT =
  'sudo node ops/restore/offsite-init.mjs --config /etc/bos-backup/config.json --engine sqlite --target <sftp:user@host:/path|s3:https://endpoint/bucket/prefix> --data ./data'
export const OFFSITE_SETUP_TIMER =
  'sudo node ops/restore/install-systemd.mjs --config /etc/bos-backup/config.json --enable'

export function parseOffsiteCode(code: unknown): OffsiteCode {
  return typeof code === 'string' && OFFSITE_CODES.has(code) ? (code as OffsiteCode) : 'ERROR'
}

/** Nothing is wrong: copies arrive, none were asked for, or the first has not come yet. Every other code is an alarm, one nobody here knows too. */
const CALM: ReadonlySet<OffsiteCode> = new Set<OffsiteCode>(['OK', 'NO_TARGET', 'NO_SNAPSHOTS'])
export const isOffsiteRed = (code: OffsiteCode): boolean => !CALM.has(code)

/** What is kept after a look. A business whose copies did arrive and whose note is gone has not turned it off, it has lost it: that is an alarm, not a calm "none". */
export function updateOffsite(raw: OffsiteRaw, before?: OffsiteKept): OffsiteKept {
  const said = parseOffsiteCode(raw.code), had = before?.had || said === 'OK', code = had && (said === 'NO_TARGET' || said === 'NO_SNAPSHOTS') ? (said === 'NO_TARGET' ? 'CHECK_STOPPED' : 'STALE') : said
  const seen = said === 'OK' && raw.checkedAt ? Date.parse(raw.checkedAt) : NaN, at = Number.isFinite(seen) ? seen : before?.at
  const restored = raw.restored === undefined && before?.restored !== undefined ? 0 : raw.restored
  return { code, ...(Number.isSafeInteger(restored) ? { restored } : {}), ...(at !== undefined && code !== 'NO_TARGET' ? { at } : {}), ...(had ? { had } : {}) }
}

/** Only this leaves the server. */
export const publicOffsite = (kept: OffsiteKept | undefined): OffsiteSaid => ({ ...(typeof kept?.restored === 'number' && Number.isSafeInteger(kept.restored) ? { restored: kept.restored } : {}), code: parseOffsiteCode(kept?.code ?? 'NO_TARGET'), ...(typeof kept?.at === 'number' && Number.isFinite(kept.at) ? { at: Math.round(kept.at) } : {}) })

/** How long ago, in plain words of the house's language. */
export function offsiteAgo(at: number, now: number, lang: 'en' | 'vi'): string {
  const sec = Math.max(0, Math.round((now - at) / 1_000))
  if (sec < 10) return lang === 'vi' ? 'vừa xong' : 'just now'
  if (sec < 60) return lang === 'vi' ? `${sec} giây trước` : sec === 1 ? '1 second ago' : `${sec} seconds ago`
  const min = Math.floor(sec / 60)
  if (min < 60) return lang === 'vi' ? `${min} phút trước` : min === 1 ? '1 minute ago' : `${min} minutes ago`
  const hours = Math.floor(min / 60)
  if (hours < 24) return lang === 'vi' ? `${hours} giờ trước` : hours === 1 ? '1 hour ago' : `${hours} hours ago`
  const days = Math.floor(hours / 24)
  return lang === 'vi' ? `${days} ngày trước` : days === 1 ? '1 day ago' : `${days} days ago`
}
