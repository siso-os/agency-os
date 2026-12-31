// origin: kit build; "keep the scanner open" as a remembered choice after InvenTree's scan dialog (MIT, github.com/inventree/InvenTree)
// Scan many codes with a phone's camera: it stays on, beeps high for a good code and low for a bad one, shakes the phone,
// and says under the picture what the last one was and how many there are, so the eyes can stay on the goods.
//   Scanner    the picture and the field for a code that will not read. `onScan` answers with the name of what it found.
//   ScanMany   a button that opens it in a sheet. "Quét liên tục" off: one code and it closes.
// The browser's own reader when it has one, else ZXing, fetched the first time a camera opens. No picture leaves the phone.
import { useCallback, useRef, useState, type FormEvent } from 'react'
import { useCameraControls } from './use-camera.ts'
import { ScanLine, Zap } from '../icons/index.ts'
import { Button, Input } from './kit.ts'
import { Sheet } from './sheet.tsx'
import { Switch } from './switch.tsx'
import { usePartT } from './words.ts'
import './scanner.css'

/** A short high beep for a good code, a longer low one for a bad one, and a touch of the phone's motor. */
export function scanSound(good = true): void {
  try {
    navigator.vibrate?.(good ? 12 : [60, 40, 60])
    const Ctx = window.AudioContext
    if (!Ctx) return
    const ctx = new Ctx(), tone = ctx.createOscillator(), loud = ctx.createGain()
    loud.gain.value = .25
    tone.frequency.value = good ? 1760 : 220
    tone.connect(loud).connect(ctx.destination)
    tone.start(); tone.stop(ctx.currentTime + (good ? .08 : .3))
    tone.onended = () => void ctx.close()
  } catch { /* no sound here: the line under the picture says it */ }
}

export interface ScannerProps {
  /** Answers with what it found ("Nồi gang 24 cm"), said under the picture. Throw (or reject) when the code is not known. */
  onScan: (code: string) => Promise<string | void> | string | void
  /** Nothing is read while this holds. */
  paused?: boolean
}

export function Scanner({ onScan, paused }: ScannerProps) {
  const t = usePartT()
  const video = useRef<HTMLVideoElement>(null)
  const [last, setLast] = useState<{ good: boolean; words: string } | null>(null)
  const [count, setCount] = useState(0)
  const [typed, setTyped] = useState('')
  const scan = useRef(onScan)
  scan.current = onScan

  const take = useCallback(async (code: string) => {
    try {
      const name = await scan.current(code)
      scanSound(true); setCount((n) => n + 1); setLast({ good: true, words: name || code })
    } catch (e) {
      scanSound(false); setLast({ good: false, words: (e instanceof Error && e.message) || t('scan.unknown', { code }) })
    }
  }, [t])

  const { state: camera, canTorch, torch, toggleTorch } = useCameraControls(video, take, paused)
  const torchLabel = t('scan.title').includes('Quét') ? (torch ? 'Tắt đèn' : 'Bật đèn') : (torch ? 'Turn off light' : 'Turn on light')

  const send = (e: FormEvent) => { e.preventDefault(); const code = typed.trim(); if (!code) return; setTyped(''); void take(code) }
  return (
    <div className="ds-scan" data-camera={camera}>
      {camera === 'off' ? <p className="ds-scan-off">{t('scan.off')}</p> : (
        <div className="ds-scan-see">
          <video ref={video} muted playsInline aria-label={t('scan.title')} />
          <i aria-hidden="true" data-roi="center" />
          {camera === 'on' && canTorch ? <button type="button" className="ds-scan-torch" aria-label={torchLabel} aria-pressed={torch} onClick={() => void toggleTorch()}><Zap aria-hidden="true" /></button> : null}
        </div>
      )}
      <p className="ds-scan-last" role="status" data-good={last ? last.good : undefined}>
        {last ? <><span>{last.words}</span>{count ? <b>{t('scan.count', { n: count })}</b> : null}</> : camera === 'on' ? t('scan.hold') : camera === 'asking' ? t('scan.asking') : null}
      </p>
      <form onSubmit={send}>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={t('scan.type')} placeholder={t('scan.type')} autoComplete="off" data-scan="" />
        <Button type="submit" variant="outline" disabled={!typed.trim()}>{t('scan.take')}</Button>
      </form>
    </div>
  )
}

const KEEP = 'ds.scan.keep'
const kept = () => { try { return window.localStorage.getItem(KEEP) !== '0' } catch { return true } }

export function ScanMany({ onScan, label, title, disabled }: ScannerProps & { label?: string; title?: string; disabled?: boolean }) {
  const t = usePartT()
  const [open, setOpen] = useState(false)
  const [keep, setKeep] = useState(kept)
  const change = (next: boolean) => { setKeep(next); try { window.localStorage.setItem(KEEP, next ? '1' : '0') } catch { /* holds for this visit */ } }
  return <>
    <Button type="button" variant="outline" disabled={disabled} onClick={() => setOpen(true)}><ScanLine aria-hidden="true" />{label ?? t('scan.button')}</Button>
    <Sheet open={open && !disabled} onClose={() => setOpen(false)} size="narrow" title={title ?? t('scan.title')} footer={<Button onClick={() => setOpen(false)}>{t('scan.done')}</Button>}>
      <Scanner onScan={async (code) => { const said = await onScan(code); if (!keep) setOpen(false); return said }} />
      <label className="ds-scan-keep"><span>{t('scan.keep')}</span><Switch checked={keep} onCheckedChange={change} label={t('scan.keep')} /></label>
    </Sheet>
  </>
}
