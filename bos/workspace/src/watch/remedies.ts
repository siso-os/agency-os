// origin: siso build. Every warning kind names who mends it (self, machine, agent, person), what it waits for, and the next
// step in both languages. Tests fail if any warning kind lacks a line here. Pure.
import type { Two } from '../keys/services.ts'
import type { CopyWrong } from './copies.ts'
import { KINDS_OF_ALARM, kindOfJob, type Alarm } from './level.ts'

export type Mender = 'self' | 'machine' | 'agent' | 'person'
export const WAIT_LABELS = {
  'first-failing-route-trace': ['Details of the first failed request', 'Thông tin về yêu cầu đầu tiên bị lỗi'],
  'provider-reply': ['Service provider response', 'Phản hồi từ nhà cung cấp dịch vụ'],
  'owner-check': ['Owner review', 'Chủ cửa hàng kiểm tra'],
  'device-heartbeat': ['Device signal', 'Tín hiệu từ thiết bị'],
  'job-retry': ['Next attempt', 'Lần chạy lại'],
  'backup-run': ['New backup', 'Bản sao lưu mới'],
  'restore-drill': ['Restore test', 'Kết quả thử khôi phục'],
  'storage-access': ['Access to backup storage', 'Quyền truy cập nơi lưu bản sao'],
} satisfies Record<string, Two>

export interface Remedy {
  readonly kind: string
  readonly mender: Mender
  readonly waitsFor: keyof typeof WAIT_LABELS
  readonly nextStep: Two
}

export const MENDER_LABELS: Readonly<Record<Mender, Two>> = {
  self: ['Automatic retry', 'Tự thử lại'],
  machine: ['Server check', 'Máy chủ tự kiểm tra'],
  agent: ['Assigned agent', 'Trợ lý xử lý'],
  person: ['Owner action', 'Chủ cửa hàng xử lý'],
}

export const ALARM_REMEDIES: Readonly<Record<Alarm, Remedy>> = {
  customers: {
    kind: 'customers',
    mender: 'agent',
    waitsFor: 'first-failing-route-trace',
    nextStep: ['Inspect the failing customer route and restore the page or intake.', 'Kiểm tra đường dẫn khách bị lỗi và khôi phục trang hoặc tiếp nhận.'],
  },
  sending: {
    kind: 'sending',
    mender: 'machine',
    waitsFor: 'provider-reply',
    nextStep: ['Retry queued outbound messages; check provider keys if retries keep failing.', 'Thử gửi lại các tin đang chờ; kiểm tra khoá dịch vụ nếu tiếp tục lỗi.'],
  },
  backup: {
    kind: 'backup',
    mender: 'person',
    waitsFor: 'owner-check',
    nextStep: ['Inspect the latest backup size and run a restore drill before clearing.', 'Kiểm tra dung lượng bản sao lưu mới nhất và chạy thử khôi phục trước khi đóng.'],
  },
  arrive: {
    kind: 'arrive',
    mender: 'machine',
    waitsFor: 'device-heartbeat',
    nextStep: ['Confirm the reporting service is online and check its last heartbeat.', 'Xác nhận dịch vụ gửi báo cáo đang hoạt động và xem lần báo gần nhất.'],
  },
  jobs: {
    kind: 'jobs',
    mender: 'self',
    waitsFor: 'job-retry',
    nextStep: ['Let the next scheduled run retry; inspect the job error if it fails twice.', 'Để lần chạy tiếp theo tự thử lại; xem lỗi tác vụ nếu hỏng hai lần.'],
  },
}

export const COPY_KINDS: readonly CopyWrong[] = ['old', 'small', 'empty', 'bare', 'broken', 'gone', 'never']
export const COPY_REMEDIES: Readonly<Record<CopyWrong, Remedy>> = {
  old: { kind: 'old', mender: 'machine', waitsFor: 'backup-run', nextStep: ['Run a fresh backup now.', 'Chạy sao lưu mới ngay.'] },
  small: { kind: 'small', mender: 'person', waitsFor: 'owner-check', nextStep: ['Compare backup size against the previous good copy.', 'So sánh dung lượng với bản tốt trước đó.'] },
  empty: { kind: 'empty', mender: 'machine', waitsFor: 'backup-run', nextStep: ['Check disk space and run a fresh backup.', 'Kiểm tra dung lượng đĩa và chạy sao lưu mới.'] },
  bare: { kind: 'bare', mender: 'person', waitsFor: 'owner-check', nextStep: ['Verify the backup includes workspace records before keeping it.', 'Kiểm tra bản sao lưu có đủ dữ liệu trước khi giữ.'] },
  broken: { kind: 'broken', mender: 'person', waitsFor: 'restore-drill', nextStep: ['Replace the unreadable archive and test restoring a copy.', 'Thay bản lưu hỏng và thử khôi phục.'] },
  gone: { kind: 'gone', mender: 'person', waitsFor: 'storage-access', nextStep: ['Restore storage credentials or path so backups are reachable.', 'Khôi phục quyền hoặc đường dẫn kho lưu trữ bản sao lưu.'] },
  never: { kind: 'never', mender: 'person', waitsFor: 'owner-check', nextStep: ['Press “Make one now”.', 'Bấm “Tạo ngay một bản”.'] },
}

export function remedyForAlarm(kind: Alarm): Remedy {
  return ALARM_REMEDIES[kind]
}

export function remedyForCopy(kind: CopyWrong): Remedy {
  return COPY_REMEDIES[kind]
}

export interface WatchRemedyInput {
  wrong?: readonly { kind: Alarm }[]
  failedJobs?: readonly { id: string }[]
  copyWrong?: CopyWrong
  offsiteRed?: boolean
  lateThings?: boolean
}

/** Collects deduplicated actionable remedies for all active alarms, failed jobs, late heartbeats, and backup warnings. */
export function remediesForWatch({ wrong = [], failedJobs = [], copyWrong, offsiteRed, lateThings }: WatchRemedyInput): Remedy[] {
  const out: Remedy[] = []
  const seen = new Set<string>()
  const add = (remedy: Remedy) => {
    const key = `${remedy.kind}:${remedy.waitsFor}`
    if (seen.has(key)) return
    seen.add(key)
    out.push(remedy)
  }
  for (const item of wrong) add(remedyForAlarm(item.kind))
  for (const job of failedJobs) add(remedyForAlarm(kindOfJob(job.id)))
  if (lateThings) add(ALARM_REMEDIES.arrive)
  if (copyWrong) add(remedyForCopy(copyWrong))
  if (offsiteRed) add(ALARM_REMEDIES.backup)
  return out
}

/** Returns any alarm or backup-warning kind missing a valid remedy line. */
export function missingRemedies(): string[] {
  const missing: string[] = []
  for (const kind of KINDS_OF_ALARM) {
    const r = ALARM_REMEDIES[kind]
    if (!r || !r.waitsFor.trim() || !r.nextStep[0].trim() || !r.nextStep[1].trim()) missing.push(`alarm:${kind}`)
  }
  for (const kind of COPY_KINDS) {
    const r = COPY_REMEDIES[kind]
    if (!r || !r.waitsFor.trim() || !r.nextStep[0].trim() || !r.nextStep[1].trim()) missing.push(`copy:${kind}`)
  }
  return missing
}
