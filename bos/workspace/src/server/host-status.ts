// origin: workspace. The owner sees known states and times, never host paths or operator detail.
import { readFileSync, statSync } from 'node:fs'
import type { RecordOfWork } from './foundation.ts'

const faults = {
  service: ['The workspace service failed its check.', 'Dịch vụ không gian làm việc không vượt qua kiểm tra.'],
  disk: ['The server is low on disk space.', 'Máy chủ sắp hết dung lượng đĩa.'],
  held: ['Writes or outgoing messages are paused.', 'Đang tạm dừng ghi dữ liệu hoặc gửi tin.'],
  backup: ['No recent backup has passed a restore test.', 'Chưa có bản sao lưu gần đây vượt qua kiểm tra khôi phục.'],
  relay: ['The alarm could not reach the monitoring service.', 'Không thể gửi cảnh báo đến dịch vụ giám sát.'],
  unknown: ['The server check did not finish.', 'Kiểm tra máy chủ chưa hoàn tất.'],
  update: ['The last update failed. The previous version is still running.', 'Cập nhật thất bại. Phiên bản trước vẫn đang chạy.'],
} as const

export function hostStatus(file: string, now = Date.now()): RecordOfWork {
  const row = { id: 'machine', does: { en: 'Server and backup checks', vi: 'Kiểm tra máy chủ và bản sao lưu' } }
  try {
    if (statSync(file).size > 4096) throw Error()
    const { at, issues, restored } = JSON.parse(readFileSync(file, 'utf8'))
    const age = now - at * 1000
    if (!Number.isSafeInteger(at) || age < 0 || age > 180_000 || !Array.isArray(issues)) throw Error()
    const keys = new Set<keyof typeof faults>()
    for (const key of issues) keys.add(typeof key === 'string' && Object.hasOwn(faults, key) ? key as keyof typeof faults : 'unknown')
    if (!Number.isSafeInteger(restored) || restored <= 0 || restored > at || at - restored > 93_600) keys.add('backup')
    const evidence: Array<RecordOfWork['evidence'][number]> = [...keys].map(key => {
      const [en, vi] = faults[key]
      return { en, vi, at: at * 1000, alert: true }
    })
    if (!keys.size) evidence.push({ en: 'Service and disk checked.', vi: 'Đã kiểm tra dịch vụ và ổ đĩa.', at: at * 1000 })
    if (!keys.has('backup')) evidence.push({ en: 'Restored a backup and checked the records.', vi: 'Đã khôi phục bản sao lưu và kiểm tra dữ liệu.', at: restored * 1000 })
    return { ...row, unavailable: false, evidence }
  } catch {
    return { ...row, unavailable: false, evidence: [{ alert: true, en: 'No recent server check received.', vi: 'Chưa nhận được kết quả kiểm tra máy chủ gần đây.' }] }
  }
}
