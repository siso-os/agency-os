// uihub: siso:scan-button
// Camera decoding: @zxing/browser (MIT); kit Drawer provides focus containment, Escape and return-to-trigger.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ScanLine } from 'lucide-react'
import { Button } from '../button/button.tsx'
import { Drawer } from '../drawer/drawer.tsx'
import { Input } from '../input/input.tsx'
import { useKitT } from '../i18n/kit.ts'
import { startCamera } from './session.ts'
import './scan-button.css'
export type ScanButtonProps = { onScan: (code: string) => void | Promise<void>; disabled?: boolean; label?: string }
export function ScanButton({ onScan, disabled = false, label }: ScanButtonProps) {
  const t = useKitT(), [open, setOpen] = useState(false)
  useEffect(() => { if (disabled) setOpen(false) }, [disabled])
  // Closing/unmounting the panel always releases camera tracks. No camera request on initial render.
  return <>
    <Button type="button" variant="outline" disabled={disabled} onClick={() => setOpen(true)}><ScanLine aria-hidden="true" />{label ?? t('scan.open')}</Button>
    <Drawer open={open && !disabled} onClose={() => setOpen(false)} title={t('scan.title')} closeLabel={t('close')}>
      {open && !disabled ? <ScanPanel onScan={onScan} onDone={() => setOpen(false)} /> : null}
    </Drawer>
  </>
}
function ScanPanel({ onScan, onDone }: { onScan: ScanButtonProps['onScan']; onDone: () => void }) {
  const t = useKitT()
  const video = useRef<HTMLVideoElement>(null), dispose = useRef<() => void>(() => {}), alive = useRef(true)
  const readRef = useRef<(value: string) => void>(() => {}), busyRef = useRef(false)
  const [code, setCode] = useState(''), [problem, setProblem] = useState<'camera' | 'lookup' | null>(null)
  const [busy, setBusy] = useState(false), [running, setRunning] = useState(true), [attempt, setAttempt] = useState(0)
  const submit = useCallback(async (value: string) => {
    if (!value.trim() || busyRef.current) return
    dispose.current(); setRunning(false); setCode(value.trim()); setProblem(null); setBusy(true); busyRef.current = true
    try { await onScan(value.trim()); if (alive.current) onDone() }
    catch { if (alive.current) setProblem('lookup') }
    finally { busyRef.current = false; if (alive.current) setBusy(false) }
  }, [onScan, onDone])
  readRef.current = value => { void submit(value) }
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => {
    if (!video.current) return
    dispose.current = startCamera(video.current, value => readRef.current(value), () => { setRunning(false); setProblem('camera') })
    return () => dispose.current()
  }, [attempt])
  return <div className="kit-scan-panel">
    <p>{t('scan.hint')}</p>
    <video ref={video} muted playsInline autoPlay aria-label={t('scan.title')} />
    <p role="status" aria-live="polite">{problem ? (problem === 'camera' ? t('scan.unavailable') : t('scan.failed')) : busy ? t('scan.busy') : running ? t('scan.camera') : ''}</p>
    {!running && <Button type="button" variant="outline" disabled={busy} onClick={() => { setProblem(null); setRunning(true); setAttempt(a => a + 1) }}>{t('scan.retry')}</Button>}
    <form onSubmit={event => { event.preventDefault(); void submit(code) }} className="kit-scan-manual">
      <label><span>{t('scan.code')}</span><Input value={code} autoComplete="off" disabled={busy} onKeyDown={event => { if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault() }} onChange={event => setCode(event.target.value)} /></label>
      <Button type="submit" disabled={busy || !code.trim()}>{busy ? t('scan.busy') : t('scan.use')}</Button>
    </form>
  </div>
}
