// origin: siso build. Stateful hook for one-tap private capture (draft autosave, back-button dismiss, voice recorder).
import { useEffect, useRef, useState } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useSaving } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { go } from '../base/words.ts'
import { isSafeHttpUrl, makeCaptureDoc } from './capture-core.ts'
import { draft } from './draft.ts'
import type { CaptureKind } from './kinds.ts'

export type CaptureCopy = {
  saving: string
  saved: string
  savedBg: string
  waiting: string
  revoked: string
  cleared: string
  undo: string
  badLink: string
  noMic: string
  saveFail: string
  open: string
}

export function useCapture({ allowed, layered, close, t }: { allowed: boolean; layered: boolean; close(): void; t: CaptureCopy }) {
  const box = useBox(), house = useHouse(), saving = useSaving(), { toast } = useToast()
  const [note] = useState(() => draft(box))
  const [mode, setMode] = useState<CaptureKind>('type')
  const [text, setText] = useState('')
  const [dirty, setDirty] = useState(false)
  const [failed, setFailed] = useState(false)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [recording, setRecording] = useState(false)
  const [secs, setSecs] = useState(0)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const composingRef = useRef(false)
  const autosaveRef = useRef<number | undefined>(undefined)
  const closingRef = useRef(false)
  const recRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const timerRef = useRef<number | undefined>(undefined)

  const pending = box.waitsWith('doc', note.id)
  const waiting = pending && saving.state === 'waiting'
  const refused = failed || (!composingRef.current && !dirty && note.started && !pending && !note.matches(text))
  const noteStatus = !allowed ? t.revoked
    : refused ? t.saveFail
    : waiting ? t.waiting
    : dirty || pending ? t.saving
    : note.started ? t.saved : ''

  function flushDraft() {
    clearTimeout(autosaveRef.current)
    if (!allowed || composingRef.current || !textRef.current) return false
    try {
      note.save(textRef.current.value)
      setDirty(false)
      setFailed(false)
      return true
    } catch {
      setFailed(true)
      return false
    }
  }

  function changeText(value: string) {
    setText(value)
    if (composingRef.current || refused) return
    if (!note.started) { flushDraft(); return }
    setDirty(true)
    clearTimeout(autosaveRef.current)
    autosaveRef.current = window.setTimeout(flushDraft, 500)
  }

  async function finishDraft(open = false) {
    if (closingRef.current || composingRef.current) return
    if (!allowed) { close(); return }
    if (refused || !flushDraft()) return
    closingRef.current = true
    setBusy(true)
    const value = textRef.current?.value ?? text
    if (note.started) await box.settled()
    if (note.started && !note.matches(value)) {
      closingRef.current = false
      setBusy(false)
      setFailed(true)
      return
    }
    if (note.canRestore) toast({ type: 'info', title: t.cleared, action: { label: t.undo, onClick: () => note.restore() } })
    else if (open && note.started) toast({ type: 'success', title: t.saved, action: { label: t.open, onClick: () => go('docs', note.id) } })
    close()
    if (open && note.started) go('docs', note.id)
  }

  const dismissRef = useRef(finishDraft)
  dismissRef.current = finishDraft
  useEffect(() => {
    if (layered) return
    const path = location.href
    history.pushState({ ...history.state, privateNote: note.id }, '')
    const back = () => { if (path === location.href && mode === 'type') void dismissRef.current() }
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('popstate', back)
      if (history.state?.privateNote === note.id && path === location.href) history.back()
    }
  }, [layered, note, mode])

  useEffect(() => () => {
    clearTimeout(autosaveRef.current)
    clearInterval(timerRef.current)
    recRef.current?.stream.getTracks().forEach(track => track.stop())
  }, [])

  function stopTracks() {
    clearInterval(timerRef.current)
    recRef.current?.stream.getTracks().forEach(track => track.stop())
    recRef.current = null
    setRecording(false)
  }

  async function saveBlob(kind: 'photo' | 'speak' | 'file', file: Blob, name: string) {
    if (!allowed || busy) return
    setBusy(true); setError('')
    try {
      const fileId = newId(), docId = newId(), now = Date.now()
      const mime = file.type || (kind === 'speak' ? 'audio/webm' : kind === 'photo' ? 'image/jpeg' : 'application/octet-stream')
      if (box.source.keepFile) await box.source.keepFile(fileId, file)
      box.together(() => {
        makeCaptureDoc(box, { id: docId, kind, fileId, fileName: name, mime, size: file.size, now, lang: house.lang })
        box.put('file', { id: fileId, name, folder: null, type: mime, size: file.size, by: box.me, at: now, of: `doc/${docId}` })
      })
      toast({ type: 'success', title: t.savedBg, action: { label: t.open, onClick: () => go('docs', docId) } })
      close()
    } catch {
      setError(t.saveFail)
      setBusy(false)
    }
  }

  function saveType() {
    void finishDraft(true)
  }

  function saveLink() {
    if (!allowed || busy) return
    const safe = isSafeHttpUrl(url)
    if (!safe) { setError(t.badLink); return }
    setBusy(true); setError('')
    try {
      const doc = makeCaptureDoc(box, { kind: 'link', url: safe, lang: house.lang })
      toast({ type: 'success', title: t.savedBg, action: { label: t.open, onClick: () => go('docs', doc.id) } })
      close()
    } catch {
      setError(t.saveFail)
      setBusy(false)
    }
  }

  async function toggleRecord() {
    if (recording) {
      recRef.current?.stop()
      return
    }
    setError('')
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(t.noMic)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      chunksRef.current = []
      rec.ondataavailable = (ev) => { if (ev.data.size) chunksRef.current.push(ev.data) }
      rec.onstop = () => {
        const mime = rec.mimeType || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type: mime })
        stopTracks()
        if (blob.size) void saveBlob('speak', blob, `ghi-am-${Date.now()}.webm`)
      }
      recRef.current = rec
      setSecs(0)
      setRecording(true)
      timerRef.current = window.setInterval(() => setSecs(s => s + 1), 1_000)
      rec.start()
    } catch {
      stopTracks()
      setError(t.noMic)
    }
  }

  function dismiss() {
    stopTracks()
    if (mode === 'type' && note.started) void finishDraft()
    else close()
  }

  return {
    house,
    note,
    mode,
    setMode,
    text,
    dirty,
    url,
    setUrl,
    busy,
    error,
    setError,
    recording,
    secs,
    textRef,
    composingRef,
    noteStatus,
    flushDraft,
    changeText,
    saveBlob,
    saveType,
    saveLink,
    toggleRecord,
    dismiss,
  }
}
