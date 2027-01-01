// origin: siso build. Read-only mapping of outside services to their real automatic server jobs,
// reusing NAMES and live job states from the automatic-jobs screen so labels match 1:1.
// Showing only: nothing here toggles or modifies any job or switch.
import { useMemo } from 'react'
import { useAll, useHouse } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import type { ExtraServiceRow, ServiceJobLine, ServiceJobsInfo } from '../keys/keys.tsx'
import { NAMES, type JobState, type Run } from '../runs/names.ts'
import { useRuns } from '../runs/use-runs.ts'
import { useSending } from '../send/use-sending.ts'
import { comesAlone } from '../supply/hold.ts'
import { SheetEmailNotice, useSheetSync } from '../supply/sheet-email.tsx'

const useT = words(
  {
    sheetsName: 'Google Sheets',
    sheetsLine: 'Reads shared supplier stock sheets on the server',
    sheetsNoKey: 'No Google service key is set on the server yet (GOOGLE_SHEETS_SA_JSON).',
    sheetsBadKey: 'The Google service key on the server could not be read.',
    sheetsNoSources: 'No Google Sheet sources are turned on yet.',
    sheetsLink: 'Open supplier lists',
    runsLink: 'Open automatic jobs',
    videoName: 'Live video',
    videoLine: 'Releases unpaid claims from live selling evenings',
    videoNote: 'Active live evenings now: {n}.',
    videoLink: 'Open live evenings',
    s_well: 'Running normally',
    s_going: 'Running now',
    s_never: 'Not run yet',
    s_again: 'Failed once, retrying soon',
    s_failed: 'Did not work',
    s_quiet: 'Quiet for too long',
    sheetSourceOff: 'Paused or manual only',
    sheetSourceNoKey: 'Waiting for Google key on server',
    sheetSourceOn: 'Auto-reading enabled',
  },
  {
    sheetsName: 'Google Sheets',
    sheetsLine: 'Đọc bảng tồn nhà cung cấp được chia sẻ trên máy chủ',
    sheetsNoKey: 'Chưa đặt khoá dịch vụ Google trên máy chủ (GOOGLE_SHEETS_SA_JSON).',
    sheetsBadKey: 'Không đọc được khoá dịch vụ Google trên máy chủ.',
    sheetsNoSources: 'Chưa có nguồn Google Sheet nào đang bật.',
    sheetsLink: 'Mở danh sách nguồn',
    runsLink: 'Mở tác vụ tự động',
    videoName: 'Buổi live',
    videoLine: 'Tự trả lại kho hàng chốt trong buổi live quá hạn chưa thanh toán',
    videoNote: 'Số buổi live đang diễn ra: {n}.',
    videoLink: 'Mở danh sách buổi live',
    s_well: 'Đang chạy bình thường',
    s_going: 'Đang chạy',
    s_never: 'Chưa chạy',
    s_again: 'Lỗi một lần, sẽ thử lại ngay',
    s_failed: 'Chưa chạy được',
    s_quiet: 'Im quá lâu',
    sheetSourceOff: 'Đang tạm dừng hoặc chỉ đọc tay',
    sheetSourceNoKey: 'Chờ đặt khoá Google trên máy chủ',
    sheetSourceOn: 'Đang tự động đọc',
  },
)

const EMAIL_JOB_IDS = ['send', 'news', 'reports', 'repeats', 'hiring', 'morning'] as const

function runStateLabel(t: ReturnType<typeof useT>, state: JobState | undefined): { stateLabel?: string; bad?: boolean } {
  if (!state) return {}
  return { stateLabel: t[`s_${state}`], bad: state === 'failed' || state === 'quiet' }
}

/** Builds read-only per-service job summaries for Settings › Outside services and Settings › Sending outside. */
export function useServiceConnections(): { jobsByService: Record<string, ServiceJobsInfo>; extraRows: ExtraServiceRow[] } {
  const t = useT()
  const house = useHouse()
  const vi = house.lang === 'vi' ? 1 : 0
  const { all: runs } = useRuns()
  const { now: sending } = useSending()
  const sync = useSheetSync()
  const supplies = useAll('supply')
  const evenings = useAll('evening')

  return useMemo(() => {
    const byId = new Map<string, Run>((runs ?? []).map((one) => [one.id, one]))
    const emailWay = sending?.ways.find((one) => one.id === 'email')
    const emailJoined = emailWay?.joined === true
    const emailRuleOn = sending?.rules.on.email === true
    const hasMorningEmail = Boolean(house.morning?.email?.trim())

    const emailJobs: ServiceJobLine[] = EMAIL_JOB_IDS.map((id) => {
      const run = byId.get(id)
      const name = NAMES[id]?.[0][vi] ?? id
      const gateOn = id === 'morning' ? emailJoined && emailRuleOn && hasMorningEmail : emailJoined && emailRuleOn
      const on = gateOn || run?.state === 'going'
      return { id, name, on, ...runStateLabel(t, run?.state) }
    })

    const sheetSources = supplies.filter((one) => one.way === 'link' && Boolean(one.sheetId?.trim()))
    const autoUrlCount = supplies.filter((one) => one.way === 'link' && !one.sheetId?.trim() && !one.off && comesAlone(one)).length
    const keyOk = sync?.reason === 'ok' || sync?.reason === 'no_sources'
    const listsRun = byId.get('lists')
    const listsOn = Boolean((sync?.enabled === true || autoUrlCount > 0) && listsRun?.state !== 'failed' && listsRun?.state !== 'quiet') || listsRun?.state === 'going'
    const sheetJobs: ServiceJobLine[] = [
      { id: 'lists', name: NAMES.lists?.[0][vi] ?? 'lists', on: listsOn, ...runStateLabel(t, listsRun?.state) },
      ...sheetSources.map((one): ServiceJobLine => {
        const auto = !one.off && comesAlone(one)
        const on = auto && keyOk
        return {
          id: `sheet:${one.id}`,
          name: one.name,
          on,
          stateLabel: !auto ? t.sheetSourceOff : !keyOk ? t.sheetSourceNoKey : t.sheetSourceOn,
          bad: auto && sync?.reason === 'invalid_key',
        }
      }),
    ]
    const sheetsLoading = sync === undefined || runs === undefined
    const emailLoading = runs === undefined || sending === undefined
    const videoLoading = runs === undefined
    const sheetsNote = sheetsLoading
      ? undefined
      : sync?.reason === 'no_key'
        ? t.sheetsNoKey
        : sync?.reason === 'invalid_key'
          ? t.sheetsBadKey
          : sheetSources.length === 0
            ? t.sheetsNoSources
            : undefined

    const eveningRun = byId.get('evening')
    const liveActive = evenings.filter((one) => one.state === 'on').length
    const eveningJobs: ServiceJobLine[] = [
      { id: 'evening', name: NAMES.evening?.[0][vi] ?? 'evening', on: Boolean(eveningRun && eveningRun.state !== 'failed' && eveningRun.state !== 'quiet'), ...runStateLabel(t, eveningRun?.state) },
    ]

    const extraRows: ExtraServiceRow[] = [
      {
        id: 'google-sheets',
        name: t.sheetsName,
        line: t.sheetsLine,
        icon: 'sheets',
        body: <SheetEmailNotice sync={sync} compact />,
        jobsInfo: { jobs: sheetsLoading ? [] : sheetJobs, loading: sheetsLoading, ...(sheetsNote ? { note: sheetsNote } : {}), href: to('supply', 'sources'), hrefLabel: t.sheetsLink },
      },
      {
        id: 'live-video',
        name: t.videoName,
        line: t.videoLine,
        icon: 'video',
        jobsInfo: { jobs: videoLoading ? [] : eveningJobs, loading: videoLoading, note: t.videoNote.replace('{n}', String(liveActive)), href: to('orders', 'live'), hrefLabel: t.videoLink },
      },
    ]

    return {
      jobsByService: {
        email: { jobs: emailLoading ? [] : emailJobs, loading: emailLoading, href: to('settings', 'runs'), hrefLabel: t.runsLink },
      },
      extraRows,
    }
  }, [t, vi, runs, sending, sync, supplies, evenings, house.morning?.email])
}
