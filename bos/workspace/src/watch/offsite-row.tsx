// origin: siso build. Off-server backup row for Settings, Data and Server health: quiet when arrived, red with what to do on fault, calm with two setup lines when off.
import { useId, useState } from 'react'
import { CircleCheck, Clock, Copy, TriangleAlert } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { Marked } from '../base/marked.tsx'
import { words } from '../base/words.ts'
import type { Run } from '../runs/names.ts'
import { OFFSITE_FAULT, OFFSITE_NEXT, OFFSITE_SETUP_INIT, OFFSITE_SETUP_TIMER, isOffsiteRed, offsiteAgo, type OffsiteSaid } from './offsite.ts'
import { useWatch } from './use-watch.ts'
import './watch.css'

const useT = words(
  {
    title: 'Copy in another place',
    asks: 'Looking…',
    proof: 'Last proven recovery {when}.',
    missingProof: 'No recent restore has passed.',
    arrived: 'Copies arrive there. Last looked {when}.',
    arrivedNoTime: 'Copies arrive there.',
    noTarget: 'All copies lie on this same server. If it is lost, they are lost with it.',
    waiting: 'The place is set. The first copy has not arrived yet.',
    lastWas: 'They were last seen there {when}.',
    how: 'How to turn it on',
    hide: 'Hide',
    setupNote: 'Run these two lines once on the server with your own SFTP or S3 address (no default target is built in), then start the server with BACKUP_STATUS=/var/lib/bos-backup/status.json.',
    step1: '1. Create the encrypted target and save the key off the server',
    step2: '2. Turn on automatic copies every minute',
    copy: 'Copy',
    copied: 'Copied',
    lookNow: 'Look at it now',
  },
  {
    title: 'Bản sao ngoài máy chủ',
    asks: 'Đang xem…',
    proof: 'Lần khôi phục đã xác minh gần nhất {when}.',
    missingProof: 'Chưa xác minh được bản khôi phục gần đây.',
    arrived: 'Bản sao vẫn đến đều. Xem lần cuối {when}.',
    arrivedNoTime: 'Bản sao vẫn đến đều.',
    noTarget: 'Mọi bản sao đang nằm trên cùng máy chủ này. Mất máy chủ là mất cả bản sao.',
    waiting: 'Đã đặt nơi lưu ngoài máy chủ, đang chờ bản sao đầu tiên đến.',
    lastWas: 'Lần cuối còn thấy: {when}.',
    how: 'Cách bật',
    hide: 'Ẩn',
    setupNote: 'Chạy hai dòng này một lần trên máy chủ với địa chỉ SFTP hoặc S3 của riêng bạn (không có nơi lưu mặc định), rồi chạy máy chủ với BACKUP_STATUS=/var/lib/bos-backup/status.json.',
    step1: '1. Khởi tạo nơi lưu mã hoá và cất khoá ở ngoài máy chủ',
    step2: '2. Bật tự động sao lưu mỗi phút',
    copy: 'Chép',
    copied: 'Đã chép',
    lookNow: 'Xem ngay',
  },
)

type T = ReturnType<typeof useT>
const fill = (says: string, what: Record<string, string>) => says.replace(/\{(\w+)\}/g, (_, key: string) => what[key] ?? '')

/** One-line summary of off-server backup health in the house's language. */
export function useOffsiteText(offsite: OffsiteSaid, now: number): { title: string; line: string } {
  const t = useT()
  const { lang } = useHouse()
  return { title: t.title, line: offsiteSummary(offsite, now, lang, t) }
}

/** One-line summary of off-server backup health in the house's language. */
export function offsiteSummary(offsite: OffsiteSaid, now: number, lang: 'en' | 'vi', t: T): string {
  const vi = lang === 'vi' ? 1 : 0
  const proven = offsite.restored && offsite.restored <= now && now - offsite.restored <= 93_600_000
  const proof = offsite.restored === undefined ? '' : ' ' + (proven ? fill(t.proof, { when: offsiteAgo(offsite.restored!, now, lang) }) : t.missingProof)
  if (offsite.code === 'OK') {
    if (offsite.at === undefined) return t.arrivedNoTime + proof
    return fill(t.arrived, { when: offsiteAgo(offsite.at, now, lang) }) + proof
  }
  if (offsite.code === 'NO_TARGET') return t.noTarget
  if (offsite.code === 'NO_SNAPSHOTS') return t.waiting
  const problem = OFFSITE_FAULT[offsite.code][vi]
  const last = offsite.at !== undefined ? ` ${fill(t.lastWas, { when: offsiteAgo(offsite.at, now, lang) })}` : ''
  return `${problem}.${last}${proof}`
}

function CopyLine({ says, t }: { says: string; t: T }) {
  const { toast } = useToast()
  return (
    <div className="ws-watch-line">
      <code>{says}</code>
      <button
        type="button"
        className="ws-quiet"
        onClick={() => {
          void navigator.clipboard.writeText(says).then(
            () => toast({ type: 'success', title: t.copied }),
            () => undefined,
          )
        }}
      >
        <Copy aria-hidden="true" />
        {t.copy}
      </button>
    </div>
  )
}

function SetupLines({ t }: { t: T }) {
  return (
    <div className="ws-watch-offsite-setup">
      <p>{t.setupNote}</p>
      <p className="ws-watch-offsite-step">{t.step1}</p>
      <CopyLine says={OFFSITE_SETUP_INIT} t={t} />
      <p className="ws-watch-offsite-step">{t.step2}</p>
      <CopyLine says={OFFSITE_SETUP_TIMER} t={t} />
    </div>
  )
}

/** Body inside the Watch (`settings/runs`) fold for off-server backups. */
export function OffsiteBody({ offsite, jobs, reload }: { offsite: OffsiteSaid; jobs: Run[]; reload: () => Promise<void> }) {
  const t = useT()
  const { lang } = useHouse()
  const { source } = useBox()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const vi = lang === 'vi' ? 1 : 0
  const red = isOffsiteRed(offsite.code)
  const look = async () => {
    setBusy(true)
    try {
      await source.runs!.now('offsite')
      await reload()
    } catch (error) {
      toast({ type: 'error', title: (error as Error).message })
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {offsite.code === 'NO_TARGET' ? <SetupLines t={t} /> : null}
      {red ? <p role="alert">{OFFSITE_NEXT[offsite.code as Exclude<OffsiteSaid['code'], 'OK' | 'NO_TARGET'>][vi]}</p> : null}
      {jobs.some((one) => one.id === 'offsite') ? (
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void look()}>
          {t.lookNow}
        </Button>
      ) : null}
    </>
  )
}

/** One row for Settings, Data: shows off-server backup health to owners only. */
export function OffsiteRow() {
  const t = useT()
  const { lang } = useHouse()
  const { now, at } = useWatch(true)
  const [open, setOpen] = useState(false)
  const panelId = useId()
  if (!now) {
    return (
      <div className="ws-setting ws-set-row ws-watch-offsite">
        <span>
          <span>
            {t.title}
            <small>{t.asks}</small>
          </span>
        </span>
        <div>
          <span className="ws-set-ground-icon">
            <Clock aria-hidden="true" />
          </span>
        </div>
      </div>
    )
  }
  const offsite: OffsiteSaid = now.offsite ?? { code: 'NO_TARGET' }
  const vi = lang === 'vi' ? 1 : 0
  const red = isOffsiteRed(offsite.code)
  const ok = offsite.code === 'OK'
  const line = offsiteSummary(offsite, at, lang, t)
  const next = red ? OFFSITE_NEXT[offsite.code as Exclude<OffsiteSaid['code'], 'OK' | 'NO_TARGET'>][vi] : ''
  return (
    <div className="ws-watch-offsite-wrap">
      <div className="ws-setting ws-set-row ws-watch-offsite">
        <span>
          <span>
            {t.title}
            <small role={red ? 'alert' : undefined} className={red ? 'ws-watch-offsite-bad' : undefined}>
              {red ? `${line} ${next}` : line}
            </small>
          </span>
        </span>
        <div>
          {offsite.code === 'NO_TARGET' ? (
            <Button variant="outline" size="sm" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
              {open ? t.hide : t.how}
            </Button>
          ) : (
            <span className="ws-set-ground-icon" data-ok={ok || undefined} data-bad={red || undefined}>
              {ok ? <CircleCheck aria-hidden="true" /> : red ? <Marked id="noticeWarn" icon={<TriangleAlert aria-hidden="true" />} size={20} /> : <Clock aria-hidden="true" />}
            </span>
          )}
        </div>
      </div>
      {offsite.code === 'NO_TARGET' && open ? (
        <div id={panelId} className="ws-watch-offsite-panel">
          <SetupLines t={t} />
        </div>
      ) : null}
    </div>
  )
}

export default OffsiteRow
