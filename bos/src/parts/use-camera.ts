// origin: kit build. The camera that reads a label: asks for 720p video, scans a centered ROI, toggles torch when supported, and releases tracks on unmount.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

type Reader = (video: HTMLVideoElement) => Promise<string | null>
type Native = { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> }
type NativeCtor = { new (options?: { formats?: string[] }): Native; getSupportedFormats?: () => Promise<string[]> }
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code']
/** The camera sees one label many times a second: the same code again within this time is the same label. */
const SAME_MS = 1500
/** Centered scan region matching the viewfinder guide frame (`inset: 28% 10%`). */
export const SCAN_ROI = { x: 0.1, y: 0.28, width: 0.8, height: 0.44 } as const
/** Preferred 720p rear camera constraints for crisp barcode edges without 4K frame bloat. */
export const SCAN_VIDEO_CONSTRAINTS = { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } as const

export interface CameraControls {
  state: 'asking' | 'on' | 'off'
  canTorch: boolean
  torch: boolean
  toggleTorch: () => Promise<void>
}

async function reader(): Promise<Reader> {
  const Ctor = (window as unknown as { BarcodeDetector?: NativeCtor }).BarcodeDetector
  const can = Ctor ? (await Ctor.getSupportedFormats?.().catch(() => [])) ?? [] : []
  if (Ctor && can.includes('ean_13')) {
    const native = new Ctor({ formats: FORMATS.filter((f) => can.includes(f)) })
    return async (video) => (await native.detect(video))[0]?.rawValue ?? null
  }
  const { BrowserMultiFormatReader } = await import('@zxing/browser')
  const zxing = new BrowserMultiFormatReader()
  const canvas = document.createElement('canvas')
  return async (video) => {
    const vw = video.videoWidth, vh = video.videoHeight
    if (!vw || !vh) return null
    const sx = Math.round(vw * SCAN_ROI.x), sy = Math.round(vh * SCAN_ROI.y)
    const sw = Math.max(1, Math.round(vw * SCAN_ROI.width)), sh = Math.max(1, Math.round(vh * SCAN_ROI.height))
    canvas.width = sw; canvas.height = sh
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh)
    try { return zxing.decodeFromCanvas(canvas).getText() } catch { return null } // no code in this picture
  }
}

export function useCameraControls(video: RefObject<HTMLVideoElement | null>, take: (code: string) => Promise<void>, paused: boolean | undefined): CameraControls {
  const [camera, setCamera] = useState<'asking' | 'on' | 'off'>('asking')
  const [canTorch, setCanTorch] = useState(false)
  const [torch, setTorch] = useState(false)
  const seen = useRef({ code: '', at: 0 }), now = useRef({ take, paused })
  const trackRef = useRef<MediaStreamTrack | null>(null), torchRef = useRef(false)
  now.current = { take, paused }

  const toggleTorch = useCallback(async () => {
    const track = trackRef.current
    if (!track?.applyConstraints) return
    const next = !torchRef.current
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
      torchRef.current = next
      setTorch(next)
    } catch { /* torch toggle unavailable on this track */ }
  }, [])

  useEffect(() => {
    let over = false
    let stream: MediaStream | undefined
    const run = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera')
      const read = await reader()
      if (over) return
      stream = await navigator.mediaDevices.getUserMedia({ video: SCAN_VIDEO_CONSTRAINTS, audio: false })
      const el = video.current
      if (over || !el) return
      const track = stream.getVideoTracks?.()[0] ?? null
      trackRef.current = track
      const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean }
      setCanTorch(Boolean(caps.torch))
      el.srcObject = stream
      await el.play()
      setCamera('on')
      while (!over) {
        if (!now.current.paused && el.readyState >= 2 && !document.hidden) {
          const code = (await read(el).catch(() => null))?.trim()
          const at = Date.now()
          if (code && !over && (code !== seen.current.code || at - seen.current.at > SAME_MS)) { seen.current = { code, at }; await now.current.take(code) }
          else if (code) seen.current.at = at // still under the camera: not another one
        }
        await new Promise((next) => { setTimeout(next, 150) })
      }
    }
    run().catch(() => { if (!over) setCamera('off') })
    return () => {
      over = true
      trackRef.current = null
      torchRef.current = false
      setCanTorch(false)
      setTorch(false)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [video])

  return { state: camera, canTorch, torch, toggleTorch }
}

export function useCamera(video: RefObject<HTMLVideoElement | null>, take: (code: string) => Promise<void>, paused?: boolean): 'asking' | 'on' | 'off' {
  return useCameraControls(video, take, paused).state
}
