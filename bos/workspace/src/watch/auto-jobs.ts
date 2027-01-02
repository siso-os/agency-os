// Single source of truth for evaluating stopped, failed, overdue, or switched-off automatic shop jobs.
// Pure evaluator reading real persisted state only; never fabricates status and never flips switches itself.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import type { Supply } from '../base/model.ts'
import { HOUR, MINUTE, wall, zoneOf } from '../calendar/times.ts'
import type { Run } from '../runs/names.ts'
import { NAMES } from '../runs/names.ts'
import type { SheetSyncStatus } from '../server/lists.ts'
import { DEFAULT_SHOP_JOBS, formatClock, resolveShopJobs, type ShopJobId } from '../shop-jobs/spec.ts'
import { comesAlone } from '../supply/hold.ts'
import { DEFAULT_POLL_INTERVAL_MS, wrongSince } from '../supply/lists.ts'
import { COPY_COSTS } from './copies.ts'
import type { Watching } from './names.ts'
import { isOffsiteRed, OFFSITE_FAULT, offsiteAgo } from './offsite.ts'

export type AutoJobKind =
  | 'supply_sheets'
  | 'haravan_orders'
  | 'haravan_stalls'
  | 'rival_fetch'
  | 'rival_search'
  | 'shop_jobs'
  | 'backups'
  | 'library_backup'
  | 'server_job'

export type AutoJobReasonCode =
  | 'off'
  | 'error'
  | 'overdue'
  | 'missing_key'
  | 'missing_config'
  | 'zero_egress'
  | 'backup_bad'

export type AutoJobActionKind = 'enable' | 'run' | 'open'

export interface AutoJobAction {
  kind: AutoJobActionKind
  label: string
  href?: string
  target?: string
}

export interface StoppedAutoJob {
  id: string
  kind: AutoJobKind
  severity: 'error' | 'warn'
  reason: AutoJobReasonCode
  title: string
  detail: string
  sinceAt?: number
  lastRunAt?: number
  lastWorkAt?: number
  action: AutoJobAction
}

export interface AutoJobsStatus {
  ok: boolean
  checkedAt: number
  items: StoppedAutoJob[]
}

export interface LibraryBackupNote {
  status: string
  reason?: string
  lastRunAt?: number
  lastWorkAt?: number
}

export interface AutoJobsInput {
  box: Pick<Box, 'one' | 'all'>
  now: number
  runs: readonly Run[]
  sheetSync?: SheetSyncStatus
  watching?: Pick<Watching, 'copies' | 'offsite'>
  canMakeCopy?: boolean
  haravan?: { installed: boolean; enabled: boolean; hasToken: boolean; hasSecret: boolean }
  hasSearchSource?: boolean
  zeroEgress?: boolean
  libraryBackup?: LibraryBackupNote | null
}

const DAILY_OVERDUE_MS = 26 * HOUR
const HARAVAN_OVERDUE_MS = 60 * MINUTE
const LIBRARY_OVERDUE_MS = 3 * HOUR
const SPECIALIZED_SERVER_JOBS = new Set(['lists', 'shop-jobs', 'own-haravan-fetch', 'stalls', 'copies', 'offsite'])

const SUPPLY_ERROR_VI: Record<string, string> = {
  sheet_no_key: 'chưa có khoá Google trên máy chủ',
  sheet_bad_key: 'khoá Google không hợp lệ',
  sheet_auth: 'Google từ chối truy cập',
  sheet_http: 'không đọc được Google Sheet lúc này',
  sheet_empty: 'bảng đang trống',
  sheet_header: 'không thấy dòng tiêu đề',
  sheet_columns: 'thiếu cột dữ liệu bắt buộc',
  address: 'địa chỉ không đúng',
  inside: 'địa chỉ thuộc mạng nội bộ',
  gone: 'không truy cập được địa chỉ bảng',
  large: 'tệp quá lớn',
  slow: 'chờ quá lâu không thấy phản hồi',
  page: 'địa chỉ yêu cầu đăng nhập',
  unit: 'cần kiểm tra đơn vị giá',
  empty: 'bảng đang trống',
  head: 'không thấy dòng tiêu đề',
  lines: 'không đọc được dòng hàng',
  long: 'bảng vượt quá 5.000 dòng',
}

const SUPPLY_ERROR_EN: Record<string, string> = {
  sheet_no_key: 'missing Google service key on the server',
  sheet_bad_key: 'invalid Google service key on the server',
  sheet_auth: 'Google refused access',
  sheet_http: 'could not read Google Sheet right now',
  sheet_empty: 'sheet tab is empty',
  sheet_header: 'header row not found',
  sheet_columns: 'required columns are missing',
  address: 'invalid address',
  inside: 'address points to a private network',
  gone: 'address could not be reached',
  large: 'file is too large',
  slow: 'timed out waiting for a reply',
  page: 'address asks for a sign-in',
  unit: 'check the price unit',
  empty: 'list is empty',
  head: 'header row not found',
  lines: 'no product rows found',
  long: 'list exceeds 5,000 rows',
}

const SUPPLY_SETTINGS_ERRORS = new Set([
  'sheet_no_key',
  'sheet_bad_key',
  'sheet_auth',
  'sheet_header',
  'sheet_columns',
  'address',
  'inside',
  'page',
])

const isGoogleSheet = (one: Supply): boolean => one.way === 'link' && Boolean(one.sheetId?.trim())

/** Human-friendly elapsed duration in Vietnamese or English. */
export function formatElapsed(ms: number, lang: Lang): string {
  const safe = Math.max(0, ms)
  const mins = Math.max(1, Math.round(safe / MINUTE))
  if (mins < 60) return lang === 'vi' ? `${mins} phút` : `${mins} min`
  const hours = Math.round(safe / HOUR)
  if (hours < 48) return lang === 'vi' ? `${hours} giờ` : hours === 1 ? '1 hour' : `${hours} hours`
  const days = Math.round(safe / (24 * HOUR))
  return lang === 'vi' ? `${days} ngày` : days === 1 ? '1 day' : `${days} days`
}

/** Local HH:MM clock in the shop's configured timezone. */
export function formatClockAt(at: number, zone: string): string {
  const d = new Date(wall(at, zone))
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

const latestPositive = (values: readonly (number | undefined)[]): number | undefined => {
  let best = 0
  for (const v of values) if (typeof v === 'number' && Number.isFinite(v) && v > best) best = v
  return best > 0 ? best : undefined
}

const supplyLastWork = (one: Supply): number | undefined => latestPositive([one.lastCheckedAt, one.read])
const supplyLastAttempt = (one: Supply): number | undefined => latestPositive([one.lastAttemptAt, one.reads.at(-1)?.at, one.lastCheckedAt, one.read])

/** Parse non-secret `library-status.json` written by host Library backup script, if present. */
export function parseLibraryBackupNote(raw: string): LibraryBackupNote | null {
  try {
    const parsed = JSON.parse(raw) as { status?: unknown; reason?: unknown; lastRunAt?: unknown; lastWorkAt?: unknown }
    if (!parsed || typeof parsed !== 'object' || typeof parsed.status !== 'string' || !parsed.status) return null
    const parseAt = (v: unknown): number | undefined => {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v
      if (typeof v === 'string' && v.trim()) {
        const t = Date.parse(v)
        if (Number.isFinite(t) && t > 0) return t
      }
      return undefined
    }
    const lastRunAt = parseAt(parsed.lastRunAt)
    const lastWorkAt = parseAt(parsed.lastWorkAt)
    return {
      status: parsed.status,
      ...(typeof parsed.reason === 'string' && parsed.reason ? { reason: parsed.reason } : {}),
      ...(lastRunAt !== undefined ? { lastRunAt } : {}),
      ...(lastWorkAt !== undefined ? { lastWorkAt } : {}),
    }
  } catch {
    return null
  }
}

/** Evaluate all automatic shop jobs from real persisted state. Returns empty `items` when everything is healthy. */
export function evaluateAutoJobs(input: AutoJobsInput): AutoJobsStatus {
  const { box, now, runs, sheetSync, watching, canMakeCopy, haravan, hasSearchSource, zeroEgress, libraryBackup } = input
  const house = box.one('house', 'house')
  const lang: Lang = house?.lang === 'en' ? 'en' : 'vi'
  const vi = lang === 'vi'
  const zone = zoneOf(box)
  const items: StoppedAutoJob[] = []
  const t = (en: string, viet: string) => (vi ? viet : en)
  const dur = (ms: number) => formatElapsed(ms, lang)
  const atClock = (at: number) => formatClockAt(at, zone)

  // 1. Supplier Google Sheets & automatic link sync
  const allLinks = box.all('supply').filter((one) => one.way === 'link')
  const sheets = allLinks.filter(isGoogleSheet)
  const activeSheets = sheets.filter((one) => !one.off)
  const activeAutoSheets = activeSheets.filter((one) => comesAlone(one))
  const sheetKeyReason =
    sheetSync?.reason === 'no_key' || sheetSync?.reason === 'invalid_key'
      ? sheetSync.reason
      : activeAutoSheets.find((one) => one.lastSkipReason)?.lastSkipReason
  const sheetKeyBlocked = Boolean(sheetKeyReason && activeSheets.length > 0)

  if (sheetKeyBlocked) {
    const lastWorkAt = latestPositive(activeSheets.map(supplyLastWork))
    const lastRunAt = latestPositive(activeSheets.map(supplyLastAttempt))
    const bad = sheetKeyReason === 'invalid_key'
    const ago = lastWorkAt ? (vi ? ` (${dur(now - lastWorkAt)} chưa cập nhật)` : ` (not updated for ${dur(now - lastWorkAt)})`) : ''
    items.push({
      id: 'supply_sheets:key',
      kind: 'supply_sheets',
      severity: 'error',
      reason: 'missing_key',
      title: t('Supplier stock sync', 'Đọc tồn kho nhà cung cấp'),
      detail: bad
        ? t(`Google service key on the server is invalid${ago}.`, `Khoá Google trên máy chủ không hợp lệ${ago}.`)
        : t(`No Google service key is set on the server${ago}.`, `Chưa gắn khoá Google trên máy chủ nên bảng tồn kho chưa tự đọc được${ago}.`),
      ...(lastWorkAt !== undefined ? { sinceAt: lastWorkAt, lastWorkAt } : {}),
      ...(lastRunAt !== undefined ? { lastRunAt } : {}),
      action: { kind: 'open', label: t('Open settings', 'Mở cài đặt'), href: '#/supply/sources' },
    })
  }

  const switchedOffSheets = activeSheets.length === 0 ? sheets : activeSheets.filter((one) => !comesAlone(one))
  if (switchedOffSheets.length > 0) {
    const lastWorkAt = latestPositive(switchedOffSheets.map(supplyLastWork))
    const lastRunAt = latestPositive(switchedOffSheets.map(supplyLastAttempt))
    const detail = lastWorkAt
      ? t(
          `Supplier stock not read for ${dur(now - lastWorkAt)} — automatic sync is switched off.`,
          `Chưa đọc tồn kho nhà cung cấp ${dur(now - lastWorkAt)} — công tắc tự đọc đang tắt.`,
        )
      : t('Automatic supplier stock sync is switched off.', 'Công tắc tự đọc tồn kho nhà cung cấp đang tắt.')
    items.push({
      id: 'supply_sheets:off',
      kind: 'supply_sheets',
      severity: 'warn',
      reason: 'off',
      title: t('Supplier stock sync', 'Đọc tồn kho nhà cung cấp'),
      detail,
      ...(lastWorkAt !== undefined ? { sinceAt: lastWorkAt, lastWorkAt } : {}),
      ...(lastRunAt !== undefined ? { lastRunAt } : {}),
      action: { kind: 'enable', label: t('Turn back on', 'Bật lại'), target: 'supply_sheets' },
    })
  }

  const activeAutoLinks = allLinks.filter((one) => !one.off && comesAlone(one))
  const failedLinks = activeAutoLinks.filter((one) => {
    const last = one.reads.at(-1)
    if (!last?.wrong || last.no || one.held) return false
    if (sheetKeyBlocked && isGoogleSheet(one) && (last.wrong === 'sheet_no_key' || last.wrong === 'sheet_bad_key')) return false
    return true
  })
  const heldLinks = activeAutoLinks.filter((one) => Boolean(one.held))
  const failedOrHeldIds = new Set([...failedLinks, ...heldLinks].map((one) => one.id))

  if (failedLinks.length > 0) {
    const first = failedLinks[0]!
    const last = first.reads.at(-1)!
    const sinceAt = wrongSince(first) ?? last.at
    const errCode = last.wrong ?? ''
    const cause = (vi ? SUPPLY_ERROR_VI : SUPPLY_ERROR_EN)[errCode]
    const who = failedLinks.length === 1 ? first.name : t(`${failedLinks.length} supplier lists`, `${failedLinks.length} bảng nhà cung cấp`)
    const needsSettings = failedLinks.some((one) => SUPPLY_SETTINGS_ERRORS.has(one.reads.at(-1)?.wrong ?? ''))
    const lastWorkAt = latestPositive(failedLinks.map(supplyLastWork))
    const lastRunAt = latestPositive(failedLinks.map(supplyLastAttempt))
    items.push({
      id: 'supply_sheets:error',
      kind: 'supply_sheets',
      severity: 'error',
      reason: 'error',
      title: t('Supplier stock sync', 'Đọc tồn kho nhà cung cấp'),
      detail: vi
        ? `${who}: đang lỗi từ ${atClock(sinceAt)}${cause ? ` (${cause})` : ''}.`
        : `${who}: failing since ${atClock(sinceAt)}${cause ? ` (${cause})` : ''}.`,
      sinceAt,
      ...(lastRunAt !== undefined ? { lastRunAt } : {}),
      ...(lastWorkAt !== undefined ? { lastWorkAt } : {}),
      action: needsSettings
        ? { kind: 'open', label: t('Open settings', 'Mở cài đặt'), href: '#/supply/sources' }
        : { kind: 'run', label: t('Run now', 'Chạy ngay'), target: 'supply_sheets' },
    })
  } else if (heldLinks.length > 0) {
    const first = heldLinks[0]!
    const who = heldLinks.length === 1 ? first.name : t(`${heldLinks.length} supplier lists`, `${heldLinks.length} bảng nhà cung cấp`)
    const sinceAt = first.held?.at
    items.push({
      id: 'supply_sheets:held',
      kind: 'supply_sheets',
      severity: 'warn',
      reason: 'error',
      title: t('Supplier stock sync', 'Đọc tồn kho nhà cung cấp'),
      detail: vi
        ? `${who}: đang tạm giữ từ ${sinceAt ? atClock(sinceAt) : 'lần đọc trước'} vì dữ liệu thay đổi bất thường.`
        : `${who}: held since ${sinceAt ? atClock(sinceAt) : 'the last read'} because the file looked unusual.`,
      ...(sinceAt !== undefined ? { sinceAt } : {}),
      action: { kind: 'open', label: t('Review now', 'Xem ngay'), href: '#/supply/sources' },
    })
  }

  const overdueLinks = activeAutoLinks.filter((one) => {
    if (failedOrHeldIds.has(one.id)) return false
    if (sheetKeyBlocked && isGoogleSheet(one)) return false
    const sheet = isGoogleSheet(one)
    const cadence = sheet ? Math.max(MINUTE, one.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS) : 24 * HOUR
    const grace = sheet ? Math.max(30 * MINUTE, cadence) : 2 * HOUR
    const lastWork = supplyLastWork(one)
    const ref = lastWork ?? one.at
    return ref > 0 && now - ref > cadence + grace
  })
  if (overdueLinks.length > 0) {
    const oldest = overdueLinks.reduce((a, b) => ((supplyLastWork(a) ?? a.at) <= (supplyLastWork(b) ?? b.at) ? a : b))
    const lastWorkAt = supplyLastWork(oldest)
    const ref = lastWorkAt ?? oldest.at
    const lastRunAt = latestPositive(overdueLinks.map(supplyLastAttempt))
    const who = overdueLinks.length === 1 ? oldest.name : t(`${overdueLinks.length} supplier lists`, `${overdueLinks.length} bảng nhà cung cấp`)
    items.push({
      id: 'supply_sheets:overdue',
      kind: 'supply_sheets',
      severity: 'warn',
      reason: 'overdue',
      title: t('Supplier stock sync', 'Đọc tồn kho nhà cung cấp'),
      detail: vi
        ? `Chưa đọc xong tồn kho nhà cung cấp ${dur(now - ref)} (${who}).`
        : `Supplier stock has not finished updating for ${dur(now - ref)} (${who}).`,
      sinceAt: ref,
      ...(lastRunAt !== undefined ? { lastRunAt } : {}),
      ...(lastWorkAt !== undefined ? { lastWorkAt } : {}),
      action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: 'supply_sheets' },
    })
  }

  // 2. Web orders / Haravan sync & external stock/price push stalls
  const haravanRun = runs.find((r) => r.id === 'own-haravan-fetch')
  if (haravan?.installed && (haravan.hasSecret || haravan.hasToken) && !haravan.enabled) {
    items.push({
      id: 'haravan_orders:off',
      kind: 'haravan_orders',
      severity: 'warn',
      reason: 'off',
      title: t('Haravan order sync', 'Lấy đơn hàng Haravan'),
      detail: t('Automatic Haravan order sync is switched off.', 'Công tắc đồng bộ đơn hàng từ Haravan đang tắt.'),
      action: { kind: 'enable', label: t('Turn back on', 'Bật lại'), target: 'haravan_orders' },
    })
  } else if (haravanRun && (haravanRun.state === 'failed' || haravanRun.state === 'quiet')) {
    const ref = haravanRun.last ?? haravanRun.when
    items.push({
      id: 'haravan_orders:error',
      kind: 'haravan_orders',
      severity: 'error',
      reason: haravanRun.state === 'quiet' ? 'overdue' : 'error',
      title: t('Haravan order sync', 'Lấy đơn hàng Haravan'),
      detail:
        haravanRun.state === 'quiet'
          ? t('Haravan order sync has not succeeded for a long time.', 'Đã quá lâu chưa lấy được đơn mới từ Haravan.')
          : t(
              `Haravan order sync is failing${ref ? ` since ${atClock(ref)}` : ''}.`,
              `Đang lỗi lấy đơn từ Haravan${ref ? ` từ ${atClock(ref)}` : ''}.`,
            ),
      ...(ref !== undefined ? { sinceAt: ref } : {}),
      ...(haravanRun.last !== undefined ? { lastRunAt: haravanRun.last } : {}),
      ...(haravanRun.when !== undefined ? { lastWorkAt: haravanRun.when } : {}),
      action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: 'haravan_orders' },
    })
  } else if (haravan?.installed && haravan.enabled && haravan.hasToken && haravanRun?.last && now - haravanRun.last > HARAVAN_OVERDUE_MS) {
    items.push({
      id: 'haravan_orders:overdue',
      kind: 'haravan_orders',
      severity: 'warn',
      reason: 'overdue',
      title: t('Haravan order sync', 'Lấy đơn hàng Haravan'),
      detail: vi
        ? `Chưa kiểm tra đơn Haravan ${dur(now - haravanRun.last)} (quá lịch mỗi 5 phút).`
        : `Haravan orders have not been checked for ${dur(now - haravanRun.last)}.`,
      sinceAt: haravanRun.last,
      lastRunAt: haravanRun.last,
      ...(haravanRun.when !== undefined ? { lastWorkAt: haravanRun.when } : {}),
      action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: 'haravan_orders' },
    })
  }

  const stallsRun = runs.find((r) => r.id === 'stalls')
  const brokenStalls = box.all('stall').filter((one) => one.way !== 'feed' && one.on && (one.went?.wrong ?? 0) > 0 && (one.went?.mute ?? 0) >= 2)
  if (brokenStalls.length > 0 || stallsRun?.state === 'failed' || stallsRun?.state === 'quiet') {
    const first = brokenStalls[0]
    const sinceAt = first?.went?.at ?? stallsRun?.last
    items.push({
      id: 'haravan_stalls:error',
      kind: 'haravan_stalls',
      severity: 'error',
      reason: 'error',
      title: t('Stock & price sync to other shops', 'Đồng bộ tồn kho và giá lên nơi bán khác'),
      detail: first
        ? vi
          ? `${first.name}: không gửi được tồn kho và giá${sinceAt ? ` từ ${atClock(sinceAt)}` : ''}.`
          : `${first.name}: stock and prices are failing to send${sinceAt ? ` since ${atClock(sinceAt)}` : ''}.`
        : t('Stock and price sync to other shops is failing.', 'Đồng bộ tồn kho và giá lên nơi bán khác đang lỗi.'),
      ...(sinceAt !== undefined ? { sinceAt } : {}),
      action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: 'haravan_stalls' },
    })
  }

  // 3. Competitor prices — fixed links (opt-in; only alerts when turned on)
  const rf = house?.rivalFetch
  if (rf?.on === true) {
    const lastWorkAt = rf.lastWorkAt ?? (rf.lastStatus && rf.lastStatus !== 'failed' ? rf.lastRunAt : undefined)
    if (zeroEgress || rf.lastReason === 'zero_egress') {
      items.push({
        id: 'rival_fetch:egress',
        kind: 'rival_fetch',
        severity: 'warn',
        reason: 'zero_egress',
        title: t('Competitor link price check', 'Đọc giá đối thủ theo link'),
        detail: t('Turned on, but zero-egress mode blocks reading outside websites.', 'Đang bật nhưng chế độ chặn kết nối ngoài đang ngăn đọc giá.'),
        ...(rf.lastRunAt !== undefined ? { lastRunAt: rf.lastRunAt } : {}),
        ...(lastWorkAt !== undefined ? { lastWorkAt } : {}),
        action: { kind: 'open', label: t('Open settings', 'Mở cài đặt'), href: '#/goods/rivals' },
      })
    } else if (rf.lastStatus === 'failed' || rf.lastReason === 'error') {
      items.push({
        id: 'rival_fetch:error',
        kind: 'rival_fetch',
        severity: 'error',
        reason: 'error',
        title: t('Competitor link price check', 'Đọc giá đối thủ theo link'),
        detail: vi
          ? `Đang lỗi đọc giá đối thủ${rf.lastRunAt ? ` từ ${atClock(rf.lastRunAt)}` : ''}${lastWorkAt ? ` — chưa đọc xong ${dur(now - lastWorkAt)}` : ''}.`
          : `Competitor price fetch failed${rf.lastRunAt ? ` at ${atClock(rf.lastRunAt)}` : ''}${lastWorkAt ? ` — last succeeded ${dur(now - lastWorkAt)} ago` : ''}.`,
        ...(rf.lastRunAt !== undefined ? { sinceAt: rf.lastRunAt, lastRunAt: rf.lastRunAt } : {}),
        ...(lastWorkAt !== undefined ? { lastWorkAt } : {}),
        action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: 'rival_fetch' },
      })
    } else if (lastWorkAt !== undefined && now - lastWorkAt > DAILY_OVERDUE_MS && box.all('rival').some((r) => r.url && r.said?.same !== false)) {
      items.push({
        id: 'rival_fetch:overdue',
        kind: 'rival_fetch',
        severity: 'warn',
        reason: 'overdue',
        title: t('Competitor link price check', 'Đọc giá đối thủ theo link'),
        detail: vi
          ? `Chưa đọc xong giá đối thủ ${dur(now - lastWorkAt)} (quá lịch mỗi ngày).`
          : `Competitor prices have not finished updating for ${dur(now - lastWorkAt)}.`,
        sinceAt: lastWorkAt,
        ...(rf.lastRunAt !== undefined ? { lastRunAt: rf.lastRunAt } : {}),
        lastWorkAt,
        action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: 'rival_fetch' },
      })
    }
  }

  // 4. Competitor prices — daily search ranking (opt-in; only alerts when turned on)
  const rs = house?.rivalSearch
  if (rs?.on === true) {
    const lastWorkAt = rs.lastWorkAt ?? (rs.lastStatus && rs.lastStatus !== 'failed' && rs.lastStatus !== 'skipped_offline' ? rs.lastRunAt : undefined)
    if (!rs.ownDomains?.length) {
      items.push({
        id: 'rival_search:config',
        kind: 'rival_search',
        severity: 'warn',
        reason: 'missing_config',
        title: t('Daily competitor price search', 'Tìm giá đối thủ mỗi ngày'),
        detail: t('Turned on, but your own shop domain is not set yet.', 'Đã bật nhưng chưa nhập tên miền của cửa hàng.'),
        action: { kind: 'open', label: t('Open settings', 'Mở cài đặt'), href: '#/goods/search' },
      })
    } else if (zeroEgress || rs.lastReason === 'zero_egress' || hasSearchSource === false || rs.lastReason === 'no_source') {
      const blocked = Boolean(zeroEgress || rs.lastReason === 'zero_egress')
      items.push({
        id: 'rival_search:source',
        kind: 'rival_search',
        severity: 'warn',
        reason: blocked ? 'zero_egress' : 'missing_config',
        title: t('Daily competitor price search', 'Tìm giá đối thủ mỗi ngày'),
        detail: blocked
          ? t('Turned on, but zero-egress mode blocks outside search.', 'Đang bật nhưng chế độ chặn kết nối ngoài đang ngăn tìm kiếm.')
          : t('Turned on, but the server has no search backend configured.', 'Đang bật nhưng máy chủ chưa kết nối công cụ tìm kiếm.'),
        ...(rs.lastRunAt !== undefined ? { lastRunAt: rs.lastRunAt } : {}),
        ...(lastWorkAt !== undefined ? { lastWorkAt } : {}),
        action: { kind: 'open', label: t('Open settings', 'Mở cài đặt'), href: '#/goods/search' },
      })
    } else if (rs.lastStatus === 'failed' || rs.lastStatus === 'skipped_offline' || rs.lastReason === 'error') {
      const refused = rs.lastStop === 'refused'
      items.push({
        id: 'rival_search:error',
        kind: 'rival_search',
        severity: 'error',
        reason: 'error',
        title: t('Daily competitor price search', 'Tìm giá đối thủ mỗi ngày'),
        detail: refused
          ? vi
            ? `Công cụ tìm kiếm đang tạm chặn${rs.lastRunAt ? ` từ ${atClock(rs.lastRunAt)}` : ''}.`
            : `Search engines temporarily refused requests${rs.lastRunAt ? ` at ${atClock(rs.lastRunAt)}` : ''}.`
          : vi
            ? `Không kết nối được công cụ tìm giá đối thủ${rs.lastRunAt ? ` từ ${atClock(rs.lastRunAt)}` : ''}.`
            : `Could not reach the price search tool${rs.lastRunAt ? ` at ${atClock(rs.lastRunAt)}` : ''}.`,
        ...(rs.lastRunAt !== undefined ? { sinceAt: rs.lastRunAt, lastRunAt: rs.lastRunAt } : {}),
        ...(lastWorkAt !== undefined ? { lastWorkAt } : {}),
        action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: 'rival_search' },
      })
    } else if (lastWorkAt !== undefined && now - lastWorkAt > DAILY_OVERDUE_MS) {
      items.push({
        id: 'rival_search:overdue',
        kind: 'rival_search',
        severity: 'warn',
        reason: 'overdue',
        title: t('Daily competitor price search', 'Tìm giá đối thủ mỗi ngày'),
        detail: vi
          ? `Chưa tìm xong giá đối thủ ${dur(now - lastWorkAt)} (quá lịch mỗi ngày).`
          : `Daily competitor price search has not succeeded for ${dur(now - lastWorkAt)}.`,
        sinceAt: lastWorkAt,
        ...(rs.lastRunAt !== undefined ? { lastRunAt: rs.lastRunAt } : {}),
        lastWorkAt,
        action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: 'rival_search' },
      })
    }
  }

  // 5. Daily shop agent jobs (all declarative shop jobs)
  const shopSpecs = resolveShopJobs(house?.shopJobs)
  const shopRuns = house?.shopJobs?.runs ?? {}
  let hasShopJobError = false
  for (const spec of shopSpecs) {
    const run = shopRuns[spec.id]
    const lastWorkAt = run?.lastWorkAt ?? (run && run.status !== 'error' ? run.at : undefined)
    if (run?.status === 'error') {
      hasShopJobError = true
      const sinceAt = run.lastErrorAt ?? run.at
      items.push({
        id: `shop_job:${spec.id}:error`,
        kind: 'shop_jobs',
        severity: 'error',
        reason: 'error',
        title: spec.title[lang],
        detail: vi
          ? `Đang lỗi từ ${atClock(sinceAt)}${lastWorkAt ? ` — chưa chạy xong ${dur(now - lastWorkAt)}` : ''}.`
          : `Failed at ${atClock(sinceAt)}${lastWorkAt ? ` — last succeeded ${dur(now - lastWorkAt)} ago` : ''}.`,
        sinceAt,
        lastRunAt: run.at,
        ...(lastWorkAt !== undefined ? { lastWorkAt } : {}),
        action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: `shop_job:${spec.id}` },
      })
    } else if (!spec.enabled) {
      // One that is off until an owner wants it has not stopped.
      if (DEFAULT_SHOP_JOBS.some((one) => one.id === spec.id && !one.enabled)) continue
      items.push({
        id: `shop_job:${spec.id}:off`,
        kind: 'shop_jobs',
        severity: 'warn',
        reason: 'off',
        title: spec.title[lang],
        detail: vi
          ? `Công tắc đang tắt${lastWorkAt ? ` — lần chạy xong gần nhất cách đây ${dur(now - lastWorkAt)}` : ''}.`
          : `Switched off${lastWorkAt ? ` — last ran ${dur(now - lastWorkAt)} ago` : ''}.`,
        ...(lastWorkAt !== undefined ? { sinceAt: lastWorkAt, lastWorkAt } : {}),
        ...(run?.at !== undefined ? { lastRunAt: run.at } : {}),
        action: { kind: 'enable', label: t('Turn back on', 'Bật lại'), target: `shop_job:${spec.id}` },
      })
    } else if (lastWorkAt !== undefined && now - lastWorkAt > DAILY_OVERDUE_MS) {
      items.push({
        id: `shop_job:${spec.id}:overdue`,
        kind: 'shop_jobs',
        severity: 'warn',
        reason: 'overdue',
        title: spec.title[lang],
        detail: vi
          ? `Chưa chạy xong ${dur(now - lastWorkAt)} (lịch mỗi ngày lúc ${formatClock(spec.at)}).`
          : `Has not finished for ${dur(now - lastWorkAt)} (scheduled daily at ${formatClock(spec.at)}).`,
        sinceAt: lastWorkAt,
        ...(run?.at !== undefined ? { lastRunAt: run.at } : {}),
        lastWorkAt,
        action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: `shop_job:${spec.id}` },
      })
    }
  }
  const shopJobsRun = runs.find((r) => r.id === 'shop-jobs')
  if (!hasShopJobError && shopJobsRun && (shopJobsRun.state === 'failed' || shopJobsRun.state === 'quiet')) {
    items.push({
      id: 'shop_job:runner',
      kind: 'shop_jobs',
      severity: 'error',
      reason: shopJobsRun.state === 'quiet' ? 'overdue' : 'error',
      title: t('Daily shop jobs', 'Công việc tự động hằng ngày'),
      detail:
        shopJobsRun.state === 'quiet'
          ? t('Daily shop jobs have not run cleanly for a long time.', 'Công việc tự động hằng ngày đã lâu chưa chạy xong.')
          : t(
              `Daily shop jobs failed${shopJobsRun.last ? ` at ${atClock(shopJobsRun.last)}` : ''}.`,
              `Công việc tự động hằng ngày bị lỗi${shopJobsRun.last ? ` lúc ${atClock(shopJobsRun.last)}` : ''}.`,
            ),
      ...(shopJobsRun.last !== undefined ? { sinceAt: shopJobsRun.last, lastRunAt: shopJobsRun.last } : {}),
      action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: 'server_job:shop-jobs' },
    })
  }

  // 6. Local, offsite, and Library backups
  const localBad = watching?.copies?.wrong
  if (localBad) {
    items.push({
      id: 'backups:local',
      kind: 'backups',
      severity: 'error',
      reason: 'backup_bad',
      title: t('Data backup', 'Sao lưu dữ liệu'),
      detail: COPY_COSTS[localBad][vi ? 1 : 0],
      ...(watching.copies.at !== undefined ? { sinceAt: watching.copies.at, lastWorkAt: watching.copies.at } : {}),
      action: canMakeCopy
        ? { kind: 'run', label: t('Back up now', 'Sao lưu ngay'), target: 'backup_copy' }
        : { kind: 'open', label: t('Open settings', 'Mở cài đặt'), href: '#/settings/runs' },
    })
  }

  const offsite = watching?.offsite
  if (offsite && isOffsiteRed(offsite.code)) {
    const code = offsite.code as keyof typeof OFFSITE_FAULT
    const ago = offsite.at ? ` (${offsiteAgo(offsite.at, now, lang)})` : ''
    items.push({
      id: 'backups:offsite',
      kind: 'backups',
      severity: 'error',
      reason: 'backup_bad',
      title: t('Offsite backup', 'Bản sao ngoài máy chủ'),
      detail: `${OFFSITE_FAULT[code][vi ? 1 : 0]}${ago}.`,
      ...(offsite.at !== undefined ? { sinceAt: offsite.at, lastWorkAt: offsite.at } : {}),
      action: { kind: 'open', label: t('Open settings', 'Mở cài đặt'), href: '#/settings/data' },
    })
  }

  if (libraryBackup && libraryBackup.status !== 'skipped_no_library') {
    const libFailed = libraryBackup.status === 'fail'
    const libStale = !libFailed && libraryBackup.lastRunAt !== undefined && now - libraryBackup.lastRunAt > LIBRARY_OVERDUE_MS
    if (libFailed || libStale) {
      items.push({
        id: 'library_backup:issue',
        kind: 'library_backup',
        severity: libFailed ? 'error' : 'warn',
        reason: libFailed ? 'error' : 'overdue',
        title: t('Library backup', 'Sao lưu Thư viện'),
        detail: libFailed
          ? t(
              `The latest Library backup failed${libraryBackup.lastRunAt ? ` at ${atClock(libraryBackup.lastRunAt)}` : ''}.`,
              `Lần sao lưu Thư viện gần nhất bị lỗi${libraryBackup.lastRunAt ? ` lúc ${atClock(libraryBackup.lastRunAt)}` : ''}.`,
            )
          : vi
            ? `Chưa kiểm tra sao lưu Thư viện ${dur(now - libraryBackup.lastRunAt!)} (quá lịch mỗi giờ).`
            : `Library backup has not checked in for ${dur(now - libraryBackup.lastRunAt!)}.`,
        ...(libraryBackup.lastRunAt !== undefined ? { sinceAt: libraryBackup.lastRunAt, lastRunAt: libraryBackup.lastRunAt } : {}),
        ...(libraryBackup.lastWorkAt !== undefined ? { lastWorkAt: libraryBackup.lastWorkAt } : {}),
        action: { kind: 'open', label: t('Open settings', 'Mở cài đặt'), href: '#/settings/runs' },
      })
    }
  }

  // 7. Any remaining failed or quiet server jobs from openJobs
  for (const run of runs) {
    if (SPECIALIZED_SERVER_JOBS.has(run.id)) continue
    if (run.state !== 'failed' && run.state !== 'quiet') continue
    const label = NAMES[run.id]?.[0]?.[vi ? 1 : 0] ?? run.name?.[vi ? 1 : 0] ?? t('Automatic task', 'Tác vụ tự động')
    items.push({
      id: `server_job:${run.id}`,
      kind: 'server_job',
      severity: 'error',
      reason: run.state === 'quiet' ? 'overdue' : 'error',
      title: label,
      detail:
        run.state === 'quiet'
          ? t('Has not finished cleanly for a long time.', 'Đã quá lâu chưa chạy xong.')
          : run.why === 'time'
            ? t('Took too long and was stopped.', 'Chạy quá lâu nên đã bị dừng.')
            : vi
              ? `Đang lỗi${run.last ? ` từ ${atClock(run.last)}` : ''}.`
              : `Failing${run.last ? ` since ${atClock(run.last)}` : ''}.`,
      ...(run.last !== undefined ? { sinceAt: run.last, lastRunAt: run.last } : {}),
      ...(run.when !== undefined ? { lastWorkAt: run.when } : {}),
      action: { kind: 'run', label: t('Run now', 'Chạy ngay'), target: `server_job:${run.id}` },
    })
  }

  items.sort((a, b) => {
    const sev = Number(b.severity === 'error') - Number(a.severity === 'error')
    if (sev !== 0) return sev
    return (a.sinceAt ?? Infinity) - (b.sinceAt ?? Infinity) || a.id.localeCompare(b.id)
  })

  return { ok: items.length === 0, checkedAt: now, items }
}

/** Narrow helper used by both server action dispatch and local offline fallback. */
export const parseShopJobTarget = (target: string): ShopJobId | null => {
  if (!target.startsWith('shop_job:')) return null
  const id = target.slice('shop_job:'.length)
  return resolveShopJobs(undefined).some((one) => one.id === id) ? (id as ShopJobId) : null
}
