// origin: siso build. The camera of the phone in the page itself: the picture, a take that stops by itself when the shot is long enough, and the other
// camera. Where a browser gives none the page takes the phone's own camera instead (`off`).
import { useCallback, useEffect, useRef, useState } from 'react'

const KINDS = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm']
export function useCamera(on: boolean, seconds: number, onTake: (file: File) => void) {
  const view = useRef<HTMLVideoElement>(null), air = useRef<MediaStream | null>(null), tape = useRef<MediaRecorder | null>(null), took = useRef(onTake)
  const [state, setState] = useState<'asking' | 'on' | 'off'>('asking'), [facing, setFacing] = useState<'environment' | 'user'>('environment'), [since, setSince] = useState(0), [ran, setRan] = useState(0)
  useEffect(() => { took.current = onTake })
  useEffect(() => {
    if (!on) return
    let gone = false
    const open = async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return setState('off')
      try {
        const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: true })
        if (gone) { for (const one of got.getTracks()) one.stop(); return }
        air.current = got; setState('on')
      } catch { if (!gone) setState('off') }
    }
    void open()
    return () => { gone = true; if (tape.current?.state === 'recording') tape.current.stop(); for (const one of air.current?.getTracks() ?? []) one.stop(); air.current = null }
  }, [on, facing])
  useEffect(() => { if (state === 'on' && view.current && view.current.srcObject !== air.current) view.current.srcObject = air.current })
  const stop = useCallback(() => { if (tape.current?.state === 'recording') tape.current.stop() }, [])
  const start = useCallback(() => {
    if (!air.current || tape.current?.state === 'recording') return
    const type = KINDS.find((one) => MediaRecorder.isTypeSupported(one)) ?? '', one = new MediaRecorder(air.current, type ? { mimeType: type } : undefined), parts: Blob[] = []
    one.ondataavailable = (event) => { if (event.data.size) parts.push(event.data) }
    one.onstop = () => { setSince(0); setRan(0); const kind = (one.mimeType || 'video/webm').split(';')[0]!; if (parts.length) took.current(new File(parts, `take-${Date.now()}.${kind.endsWith('mp4') ? 'mp4' : 'webm'}`, { type: kind })) }
    tape.current = one; one.start(); setRan(0); setSince(performance.now())
  }, [])
  useEffect(() => {
    if (!since) return
    const beat = setInterval(() => { const now = (performance.now() - since) / 1000; setRan(now); if (now >= seconds) stop() }, 60)
    return () => clearInterval(beat)
  }, [since, seconds, stop])
  return { view, state, facing, rec: since > 0, ran, start, stop, turn: () => setFacing((was) => (was === 'user' ? 'environment' : 'user')) }
}
/** A file as an address, as long as it is shown. */
export function useTake(file: File | null): string | null {
  const [made, setMade] = useState<{ file: File; url: string } | null>(null)
  useEffect(() => { if (!file) return; const url = URL.createObjectURL(file); setMade({ file, url }); return () => URL.revokeObjectURL(url) }, [file])
  return made && made.file === file ? made.url : null
}
