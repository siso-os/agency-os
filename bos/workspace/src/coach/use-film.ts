// origin: siso build. A film of oneself: the camera, the marks that are pressed while it runs, and the film on this device until it is sent. Whoever leaves takes it all with them.
import { useCallback, useEffect, useRef, useState } from 'react'
import { newId, type PracticeMark } from '../base/model.ts'
import { MOST, kindFor, marked } from './film.ts'

export interface Taken { blob: Blob; url: string; marks: PracticeMark[]; long: number }
/** The voice as it is: nothing taken away and nothing made louder, or nobody can say how it sounded. */
const ASKED: MediaStreamConstraints = { video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }
const RATE = { audioBitsPerSecond: 128_000, videoBitsPerSecond: 1_500_000 }
export function useCamera(asks: string[]) {
  const [is, setIs] = useState<'off' | 'asks' | 'no' | 'on' | 'films' | 'kept'>('off'), [n, setN] = useState(0), [ms, setMs] = useState(0), [taken, setTaken] = useState<Taken>()
  const stream = useRef<MediaStream>(null), films = useRef<MediaRecorder>(null), began = useRef(0), marks = useRef<PracticeMark[]>([]), here = useRef(true)
  const quiet = useCallback(() => { stream.current?.getTracks().forEach((one) => { one.stop() }); stream.current = null }, [])
  useEffect(() => { here.current = true; return () => { here.current = false; if (films.current?.state === 'recording') films.current.stop(); quiet() } }, [quiet])
  useEffect(() => () => { if (taken) URL.revokeObjectURL(taken.url) }, [taken])
  const open = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setIs('no'); return }
    setIs('asks')
    try { const got = await navigator.mediaDevices.getUserMedia(ASKED); if (!here.current) { got.getTracks().forEach((one) => { one.stop() }); return } stream.current = got; setTaken(undefined); setIs('on') } catch { if (here.current) setIs('no') }
  }
  const mark = (words: string) => { marks.current = marked(marks.current, { id: newId(), at: Math.round(performance.now() - began.current), words }) }
  const start = () => {
    const from = stream.current; if (!from) return
    const type = kindFor((one) => MediaRecorder.isTypeSupported(one)), parts: Blob[] = [], one = new MediaRecorder(from, { ...(type ? { mimeType: type } : {}), ...RATE })
    one.ondataavailable = ({ data }) => { if (data.size) parts.push(data) }
    one.onstop = () => { quiet(); if (!here.current) return; const blob = new Blob(parts, { type: (one.mimeType || 'video/webm').split(';')[0]! }); setTaken({ blob, url: URL.createObjectURL(blob), marks: marks.current, long: Math.round(performance.now() - began.current) }); setIs('kept') }
    films.current = one; marks.current = []; began.current = performance.now(); one.start(1000); setN(0); setMs(0); if (asks[0]) mark(asks[0]); setIs('films')
  }
  const stop = useCallback(() => { if (films.current?.state === 'recording') films.current.stop() }, [])
  const next = () => { const words = asks[n + 1]; if (words === undefined) { stop(); return } mark(words); setN(n + 1) }
  const drop = () => { setTaken(undefined); setIs('off') }
  useEffect(() => { if (is !== 'films') return; const timer = setInterval(() => { const long = performance.now() - began.current; setMs(long); if (long >= MOST) stop() }, 250); return () => { clearInterval(timer) } }, [is, stop])
  const show = useCallback((at: HTMLVideoElement | null) => { if (at && at.srcObject !== stream.current) at.srcObject = stream.current }, [])
  return { is, n, ms, taken, open, start, next, stop, drop, show }
}
/** A film that is looked at: where it stands, and a jump to a mark. */
export function usePlayer() {
  const film = useRef<HTMLVideoElement>(null), [ms, setMs] = useState(0)
  const goTo = (at: number, plays = true) => { const one = film.current; if (!one) return; one.currentTime = at / 1000; setMs(at); if (plays) void one.play().catch(() => undefined) }
  return { film, ms, goTo, props: { ref: film, onTimeUpdate: () => { if (film.current) setMs(Math.round(film.current.currentTime * 1000)) } } }
}
