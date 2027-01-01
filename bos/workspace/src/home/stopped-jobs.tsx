// Owner-only first-screen status:
// - Self-stopped, failed, or overdue automatic jobs keep warning loudly (no close button).
// - Jobs the owner switched off show one quiet line with "Turn back on" and a close button that stays closed persistently.
// - Hidden completely when healthy or for non-owners.
import { useEffect, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { isOn } from '../own/block.ts'
import { words } from '../base/words.ts'
import { patchShopJob } from '../shop-jobs/spec.ts'
import { comesAlone } from '../supply/hold.ts'
import { evaluateAutoJobs, parseShopJobTarget, type AutoJobsStatus, type StoppedAutoJob } from '../watch/auto-jobs.ts'
import './stopped-jobs.css'

const useT = words(
  {
    title: 'Automatic jobs stopped',
    titleMany: '{n} automatic jobs need attention',
    working: 'Working…',
    enabled: 'Turned back on',
    ran: 'Started again',
    failed: 'Could not complete that right now.',
    dismiss: 'Close',
    dismissLabel: 'Close notice for {name}',
    offGroup: 'Switched-off automatic jobs',
  },
  {
    title: 'Việc tự động đang dừng',
    titleMany: '{n} việc tự động cần kiểm tra',
    working: 'Đang xử lý…',
    enabled: 'Đã bật lại',
    ran: 'Đã chạy lại',
    failed: 'Chưa xử lý được lúc này.',
    dismiss: 'Đóng',
    dismissLabel: 'Đóng thông báo cho {name}',
    offGroup: 'Việc tự động đã tắt',
  },
)

export function StoppedJobsBanner() {
  const box = useBox()
  const me = useMe()
  const house = useHouse()
  const supplies = useAll('supply')
  const stalls = useAll('stall')
  const rivals = useAll('rival')
  const now = useNow(60_000)
  const t = useT()
  const { toast } = useToast()
  const owner = isOwner(me)
  const api = box.source.autoJobs

  const [remote, setRemote] = useState<AutoJobsStatus | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    if (!owner || !api) {
      setRemote(null)
      return
    }
    let alive = true
    void api
      .status()
      .then((next) => {
        if (alive) setRemote(next)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [owner, api, now, house, supplies, stalls, rivals])

  if (!owner) return null

  const status = api ? remote : evaluateAutoJobs({ box, now, runs: [] })
  if (!status || status.items.length === 0) return null

  const dismissed = house.dismissedOffJobs ?? {}
  const faults = status.items.filter((one) => one.reason !== 'off')
  const offItems = status.items.filter((one) => one.reason === 'off' && !dismissed[one.id])
  if (faults.length === 0 && offItems.length === 0) return null

  const hasError = faults.some((one) => one.severity === 'error')
  const heading = faults.length === 1 ? t.title : t.titleMany.replace('{n}', String(faults.length))

  const clearDismissed = (id: string) => {
    if (!dismissed[id]) return
    const next = { ...dismissed }
    delete next[id]
    box.patch('house', 'house', { dismissedOffJobs: Object.keys(next).length ? next : undefined })
  }

  const dismissOffItem = (id: string) => {
    box.patch('house', 'house', { dismissedOffJobs: { ...dismissed, [id]: Date.now() } })
  }

  const handleAction = async (item: StoppedAutoJob) => {
    const { kind, target } = item.action
    if (kind === 'open' || !target) return
    setBusyId(item.id)
    try {
      if (api) {
        const next = await api.act({ kind, target })
        setRemote(next)
      } else if (kind === 'enable') {
        const shopId = parseShopJobTarget(target)
        if (shopId) {
          box.patch('house', 'house', { shopJobs: patchShopJob(house.shopJobs, shopId, { enabled: true }) })
        } else if (target === 'supply_sheets') {
          const sheets = box.all('supply').filter((one) => one.way === 'link' && Boolean(one.sheetId?.trim()))
          const active = sheets.filter((one) => !one.off)
          const list = active.length ? active.filter((one) => !comesAlone(one)) : sheets
          box.together(() => {
            for (const one of list) box.patch('supply', one.id, { off: false, daily: true, ask: Date.now() })
          })
        }
      }
      if (kind === 'enable') clearDismissed(item.id)
      toast({ title: kind === 'enable' ? t.enabled : t.ran })
    } catch (error) {
      toast({ title: error instanceof Error && error.message ? error.message : t.failed, type: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      {faults.length > 0 ? (
        <section
          className="ws-auto-stopped"
          data-tone={hasError ? 'crit' : 'warn'}
          data-testid="stopped-auto-jobs"
          aria-label={heading}
        >
          <div className="ws-auto-stopped-head">
            <AlertTriangle aria-hidden="true" />
            <h2>{heading}</h2>
          </div>
          <ul className="ws-auto-stopped-list">
            {faults.map((item) => (
              <li key={item.id} className="ws-auto-stopped-row" data-severity={item.severity} data-job-id={item.id}>
                <div className="ws-auto-stopped-copy">
                  <b>{item.title}</b>
                  <p>{item.detail}</p>
                </div>
                <div className="ws-auto-stopped-act">
                  {item.action.kind === 'open' && item.action.href ? (
                    item.action.href.startsWith('#/supply') && !isOn(house, 'supply') ? null : (
                      <Button size="sm" variant="outline" render={<a href={item.action.href} />} nativeButton={false}>
                        {item.action.label}
                      </Button>
                    )
                  ) : (
                    <Button
                      size="sm"
                      variant={item.severity === 'error' ? 'default' : 'outline'}
                      disabled={busyId === item.id}
                      onClick={() => {
                        void handleAction(item)
                      }}
                    >
                      {busyId === item.id ? t.working : item.action.label}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {offItems.length > 0 ? (
        <ul className="ws-auto-off-list" data-testid="switched-off-auto-jobs" aria-label={t.offGroup}>
          {offItems.map((item) => (
            <li key={item.id} className="ws-auto-off-line" data-job-id={item.id}>
              <span>
                <b>{item.title}:</b> {item.detail}
              </span>
              <div className="ws-auto-off-act">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busyId === item.id}
                  onClick={() => {
                    void handleAction(item)
                  }}
                >
                  {busyId === item.id ? t.working : item.action.label}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t.dismissLabel.replace('{name}', item.title)}
                  title={t.dismiss}
                  onClick={() => dismissOffItem(item.id)}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}
