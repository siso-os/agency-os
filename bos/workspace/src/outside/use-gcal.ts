// origin: siso build. Hook for a person's own two-way Google Calendar connection on the "Who and when" settings page.
import { useEffect, useState } from 'react'
import type { Box } from '../base/box.ts'
import type { GCalInfo } from '../base/model.ts'

export function useGCal(box: Box) {
  const [info, setInfo] = useState<GCalInfo | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    if (!box.source.gcal) return
    try { setInfo(await box.source.gcal.status()) } catch { setInfo(null) }
  }

  useEffect(() => {
    let alive = true
    if (box.source.gcal) {
      void box.source.gcal.status().then((got) => { if (alive) setInfo(got) }).catch(() => { if (alive) setInfo(null) })
    }
    return () => { alive = false }
  }, [box])

  const begin = async () => {
    if (!box.source.gcal) return
    setBusy(true)
    try {
      const { url } = await box.source.gcal.begin()
      if (url) location.assign(url)
    } finally { setBusy(false) }
  }

  const syncNow = async () => {
    if (!box.source.gcal) return
    setBusy(true)
    try { setInfo(await box.source.gcal.sync()) } finally { setBusy(false) }
  }

  const end = async () => {
    if (!box.source.gcal) return
    setBusy(true)
    try { await box.source.gcal.end(); await load() } finally { setBusy(false) }
  }

  return { info, busy, begin, syncNow, end }
}
