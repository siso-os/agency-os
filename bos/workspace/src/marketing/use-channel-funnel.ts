// origin: siso build. Hook for Marketing channel funnel state, single-source funnel query, and inline record/undo/revoke actions.
import { useMemo, useState } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Span } from './post.ts'
import { fill } from './said.ts'
import {
  detectPostChannelFromUrl,
  mayRecordPostLinks,
  normalizeSafeUrl,
  postLinksFunnelOf,
  recordPostLinks,
  revokePostLink,
  undoPostLink,
  type PostChannel,
  type PostLinkEntry,
  type RecordPostLinksResult,
} from './post-links.ts'
import { postChannelLabel, usePostLinkWords } from './post-links-said.ts'

export type FunnelDrawerView =
  | { kind: 'channel_posts'; channel: PostChannel }
  | { kind: 'person_posts'; personId: string }
  | { kind: 'missing_products'; channel: PostChannel }

export interface FunnelFeedback {
  tone: 'ok' | 'warn' | 'crit'
  text: string
  undoId?: string
}

export function useChannelFunnel(period: Span, may?: boolean) {
  const box = useBox(), me = useMe(), t = usePostLinkWords(), { toast } = useToast()
  const stints = useAll('stint'), pitches = useAll('pitch'), copies = useAll('copy')
  const outlets = useAll('outlet'), rows = useAll('row'), people = useAll('person'), roles = useAll('role')

  const [drawer, setDrawer] = useState<FunnelDrawerView | null>(null)
  const [urlInput, setUrlInput] = useState('')
  const [channelPick, setChannelPick] = useState<'' | PostChannel>('')
  const [productPick, setProductPick] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<FunnelFeedback | null>(null)

  const canWrite = useMemo(
    () => (may === false ? false : mayRecordPostLinks(box, me)),
    [box, me, may, people, roles],
  )
  const funnel = useMemo(
    () => postLinksFunnelOf(box, { span: period }),
    [box, period.from, period.until, stints, pitches, copies, outlets, rows, people],
  )

  const trimmedUrl = urlInput.trim()
  const detectedChannel = trimmedUrl ? detectPostChannelFromUrl(trimmedUrl) : undefined
  const urlInvalid = Boolean(trimmedUrl) && !normalizeSafeUrl(trimmedUrl)

  const runRecord = async () => {
    if (busy) return
    if (!canWrite) { setFeedback({ tone: 'crit', text: t.permissionDenied }); return }
    if (trimmedUrl && !normalizeSafeUrl(trimmedUrl)) { setFeedback({ tone: 'crit', text: t.invalidUrl }); return }
    if (!trimmedUrl && !channelPick) { setFeedback({ tone: 'warn', text: t.missingInput }); return }
    setBusy(true)
    try {
      const payload = {
        items: [{
          ...(productPick ? { goodId: productPick } : {}),
          ...(trimmedUrl ? { url: trimmedUrl } : {}),
          ...(channelPick ? { channel: channelPick } : {}),
        }],
        via: 'ui' as const,
      }
      let result: { ok: boolean; why?: string; items?: { status: string; id?: string; channel?: PostChannel }[] }
      if (box.source.recordPostLinks) {
        const res = await box.source.recordPostLinks(payload)
        const json = (await res.json().catch(() => ({}))) as typeof result
        result = res.ok ? json : { ok: false, why: json.why ?? (res.status === 403 ? 'denied' : 'invalid') }
      } else {
        const local: RecordPostLinksResult = recordPostLinks(box, me, payload)
        if (!local.ok) result = { ok: false, why: local.stop }
        else {
          if (local.changes.length) box.take(local.changes)
          result = { ok: true, items: local.items }
        }
      }
      if (!result.ok) {
        setFeedback({ tone: 'crit', text: result.why === 'denied' ? t.permissionDenied : t.invalidUrl })
        return
      }
      const first = result.items?.[0]
      if (!first) return
      if (first.status === 'recorded') {
        const label = first.channel ? postChannelLabel(first.channel, t) : ''
        const msg = fill(t.recordedOk, { channel: label })
        setFeedback({ tone: 'ok', text: msg, ...(first.id ? { undoId: first.id } : {}) })
        setUrlInput('')
        toast({ type: 'success', title: msg })
      } else if (first.status === 'already_recorded') {
        setFeedback({ tone: 'warn', text: t.alreadyRecorded })
      } else if (first.status === 'needs_clarification') {
        setFeedback({ tone: 'warn', text: t.needsClarification })
      } else {
        setFeedback({ tone: 'crit', text: t.invalidUrl })
      }
    } finally {
      setBusy(false)
    }
  }

  const runUndo = async (id: string) => {
    if (!canWrite || busy) return
    setBusy(true)
    try {
      let ok = false, why = ''
      if (box.source.undoPostLink) {
        const res = await box.source.undoPostLink({ id })
        const json = (await res.json().catch(() => ({}))) as { ok?: boolean; why?: string }
        ok = res.ok && Boolean(json.ok)
        why = json.why ?? ''
      } else {
        const local = undoPostLink(box, me, { id })
        if (local.ok) { box.take(local.changes); ok = true } else why = local.stop
      }
      if (ok) {
        setFeedback({ tone: 'ok', text: t.undoneOk })
        toast({ type: 'success', title: t.undoneOk })
      } else {
        setFeedback({ tone: 'crit', text: why === 'window_expired' ? t.undoExpired : t.permissionDenied })
      }
    } finally {
      setBusy(false)
    }
  }

  const runRevoke = async (id: string) => {
    if (!canWrite || busy) return
    setBusy(true)
    try {
      let ok = false
      if (box.source.revokePostLink) {
        const res = await box.source.revokePostLink({ id })
        const json = (await res.json().catch(() => ({}))) as { ok?: boolean }
        ok = res.ok && Boolean(json.ok)
      } else {
        const local = revokePostLink(box, me, { id })
        if (local.ok) { box.take(local.changes); ok = true }
      }
      if (ok) toast({ type: 'success', title: t.revokedOk })
      else setFeedback({ tone: 'crit', text: t.permissionDenied })
    } finally {
      setBusy(false)
    }
  }

  const canActOnEntry = (entry: PostLinkEntry) => canWrite && (entry.by === me.id || isOwner(me))

  return {
    t,
    funnel,
    canWrite,
    drawer,
    setDrawer,
    urlInput,
    setUrlInput: (val: string) => { setUrlInput(val); setFeedback(null) },
    channelPick,
    setChannelPick,
    productPick,
    setProductPick,
    busy,
    feedback,
    trimmedUrl,
    detectedChannel,
    urlInvalid,
    runRecord,
    runUndo,
    runRevoke,
    canActOnEntry,
  }
}
