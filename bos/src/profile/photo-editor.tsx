// uihub: siso:bos-photo-editor
// Drop, paste, pick, or take a photo; pan, zoom, and rotate inside a round or square mask with mouse, touch (drag/pinch),
// and keyboard (arrows to pan, +/- to zoom, q/e to rotate, r to reset). Pure Canvas export returning a Blob via onSave(blob).
import { useCallback, useId, useRef, useState, type ChangeEvent, type ClipboardEvent, type DragEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type WheelEvent } from 'react'
import { useFileUrls, useFollowing } from '../hooks/page.ts'
import { Camera, Circle, RotateCcw, RotateCw, Square, Undo2, Upload, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './profile.css'

export type CropShape = 'circle' | 'square'

export interface PhotoEditorProps extends BosCommon {
  /** Initial image URL or data URL. */
  src?: string
  /** Mask shape (default circle). */
  shape?: CropShape
  /** Allow switching between round and square masks. */
  allowShapeSwitch?: boolean
  /** Output square dimension in px (default 512). */
  outputSize?: number
  /** MIME type for the exported Blob (default image/png). */
  outputType?: 'image/png' | 'image/jpeg' | 'image/webp'
  /** Called with the cropped Blob on save. */
  onSave?: (blob: Blob) => void
  onCancel?: () => void
  /** Show camera capture button (capture="user"). */
  allowCamera?: boolean
}

const STAGE = 260
const MASK = 212
const MIN_ZOOM = 1
const MAX_ZOOM = 3.5

export function PhotoEditor({
  src: initialSrc,
  shape: initialShape = 'circle',
  allowShapeSwitch = true,
  outputSize = 512,
  outputType = 'image/png',
  onSave,
  onCancel,
  allowCamera = true,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: PhotoEditorProps) {
  const t = useBosT()
  const fileId = useId()
  const camId = useId()
  const [src, setSrc] = useFollowing<string | null>(initialSrc ?? null)
  const [shape, setShape] = useState<CropShape>(initialShape)
  const [zoom, setZoom] = useFollowing(1, initialSrc)
  const [rotation, setRotation] = useFollowing(0, initialSrc)
  const [offset, setOffset] = useFollowing({ x: 0, y: 0 }, initialSrc)
  const [dragging, setDragging] = useState(false)
  const [dropActive, setDropActive] = useState(false)
  const [saving, setSaving] = useState(false)
  const [imgError, setImgError] = useFollowing<string | null>(null, initialSrc)
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null)

  const imgRef = useRef<HTMLImageElement | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const files = useFileUrls(), picked = useRef<string | null>(null)
  const dragRef = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number } | null>(null)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinchDistRef = useRef<number | null>(null)

  const loadFile = useCallback((file: File | null | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setImgError(t('photo.notImage'))
      return
    }
    files.close(picked.current)
    const url = picked.current = files.open(file)
    setSrc(url)
    setZoom(1)
    setRotation(0)
    setOffset({ x: 0, y: 0 })
    setImgError(null)
  }, [t, files, setSrc, setZoom, setRotation, setOffset, setImgError])

  const reset = () => {
    setZoom(1)
    setRotation(0)
    setOffset({ x: 0, y: 0 })
  }

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    loadFile(e.target.files?.[0])
    e.target.value = ''
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDropActive(false)
    if (readOnly) return
    loadFile(e.dataTransfer.files?.[0])
  }

  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (readOnly) return
    const items = [...(e.clipboardData?.items ?? [])]
    const imgItem = items.find((item) => item.type.startsWith('image/'))
    if (imgItem) {
      e.preventDefault()
      loadFile(imgItem.getAsFile())
    }
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!src || readOnly) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size === 1) {
      dragRef.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y }
      setDragging(true)
    } else if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()]
      pinchDistRef.current = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y)
      dragRef.current = null
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size === 2 && pinchDistRef.current) {
      const pts = [...pointersRef.current.values()]
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y)
      const factor = dist / pinchDistRef.current
      pinchDistRef.current = dist
      if (Number.isFinite(factor) && factor > 0.5 && factor < 2) {
        setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z * factor)))
      }
      return
    }
    const drag = dragRef.current
    if (!drag || drag.id !== e.pointerId) return
    setOffset({ x: drag.ox + (e.clientX - drag.sx), y: drag.oy + (e.clientY - drag.sy) })
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size < 2) pinchDistRef.current = null
    if (dragRef.current?.id === e.pointerId) {
      dragRef.current = null
      setDragging(false)
    }
  }

  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (!src || readOnly) return
    e.preventDefault()
    const step = e.deltaY < 0 ? 0.12 : -0.12
    setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z + step)))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!src || readOnly) return
    const step = e.shiftKey ? 18 : 6
    if (e.key === 'ArrowLeft') { e.preventDefault(); setOffset((o) => ({ ...o, x: o.x - step })) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setOffset((o) => ({ ...o, x: o.x + step })) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setOffset((o) => ({ ...o, y: o.y - step })) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setOffset((o) => ({ ...o, y: o.y + step })) }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom((z) => Math.min(MAX_ZOOM, z + 0.15)) }
    else if (e.key === '-') { e.preventDefault(); setZoom((z) => Math.max(MIN_ZOOM, z - 0.15)) }
    else if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); setRotation((r) => (r - 90 + 360) % 360) }
    else if (e.key === 'e' || e.key === 'E') { e.preventDefault(); setRotation((r) => (r + 90) % 360) }
    else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); reset() }
  }

  const handleSave = () => {
    const img = imgRef.current
    if (!src || !img || !onSave) return
    setSaving(true)
    setImgError(null)
    try {
      const canvas = document.createElement('canvas')
      canvas.width = outputSize
      canvas.height = outputSize
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unavailable')

      if (shape === 'circle') {
        ctx.beginPath()
        ctx.arc(outputSize / 2, outputSize / 2, outputSize / 2, 0, Math.PI * 2)
        ctx.closePath()
        ctx.clip()
      }

      const ratio = outputSize / MASK
      const natW = img.naturalWidth || imgSize?.w || MASK
      const natH = img.naturalHeight || imgSize?.h || MASK
      const baseScale = Math.max(MASK / natW, MASK / natH)
      const drawScale = baseScale * zoom * ratio

      ctx.translate(outputSize / 2 + offset.x * ratio, outputSize / 2 + offset.y * ratio)
      ctx.rotate((rotation * Math.PI) / 180)
      ctx.drawImage(img, (-natW * drawScale) / 2, (-natH * drawScale) / 2, natW * drawScale, natH * drawScale)

      canvas.toBlob((blob) => {
        setSaving(false)
        if (!blob) { setImgError(t('photo.saveFail')); return }
        onSave(blob)
      }, outputType, 0.92)
    } catch {
      setSaving(false)
      setImgError(t('photo.saveFail'))
    }
  }

  const fill = MASK + 4
  const baseW = imgSize ? (imgSize.w >= imgSize.h ? (fill * imgSize.w) / Math.max(1, imgSize.h) : fill) : fill
  const baseH = imgSize ? (imgSize.h > imgSize.w ? (fill * imgSize.h) / Math.max(1, imgSize.w) : fill) : fill
  const imgTransform = `translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scale(${zoom})`

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('photo.label')} height={360}>
      {() => (
        <section
          className={['bos bos-photo', className].filter(Boolean).join(' ')}
          aria-label={t('photo.title')}
          onPaste={onPaste}
        >
          <div className="bos-photo-grid">
            <div
              className="bos-photo-stage"
              data-shape={shape}
              data-dragging={dragging || undefined}
              data-drop={dropActive || undefined}
              style={{ inlineSize: STAGE, blockSize: STAGE }}
              tabIndex={src && !readOnly ? 0 : undefined}
              aria-label={t('photo.stageLabel')}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onWheel={onWheel}
              onKeyDown={onKeyDown}
              onDragOver={(e) => { e.preventDefault(); if (!readOnly) setDropActive(true) }}
              onDragLeave={() => setDropActive(false)}
              onDrop={onDrop}
            >
              {src ? (
                <>
                  <img
                    ref={imgRef}
                    src={src}
                    alt={t('photo.previewAlt')}
                    className="bos-photo-img"
                    draggable={false}
                    style={{ inlineSize: baseW, blockSize: baseH, transform: imgTransform }}
                    onLoad={(e) => {
                      const el = e.currentTarget
                      setImgSize({ w: el.naturalWidth || MASK, h: el.naturalHeight || MASK })
                    }}
                    onError={() => setImgError(t('photo.loadFail'))}
                  />
                  <div className="bos-photo-mask" data-shape={shape} aria-hidden="true">
                    {dragging ? <span className="bos-photo-thirds" /> : null}
                  </div>
                </>
              ) : (
                <div className="bos-photo-empty">
                  <Upload size={26} aria-hidden="true" />
                  <span>{t('photo.dropHint')}</span>
                </div>
              )}
            </div>

            <div className="bos-photo-side">
              <div className="bos-photo-pickers">
                <input ref={fileRef} id={fileId} type="file" accept="image/*" hidden onChange={onFileChange} disabled={readOnly} />
                <input ref={camRef} id={camId} type="file" accept="image/*" capture="user" hidden onChange={onFileChange} disabled={readOnly} />
                {!readOnly ? (
                  <>
                    <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                      <Upload aria-hidden="true" />{src ? t('photo.replace') : t('photo.choose')}
                    </Button>
                    {allowCamera ? (
                      <Button size="sm" variant="outline" onClick={() => camRef.current?.click()}>
                        <Camera aria-hidden="true" />{t('photo.camera')}
                      </Button>
                    ) : null}
                  </>
                ) : null}
              </div>

              {src ? (
                <>
                  <div className="bos-photo-previews" aria-hidden="true">
                    <span className="bos-photo-thumb" data-shape={shape} style={{ inlineSize: 52, blockSize: 52 }}>
                      <img src={src} alt="" style={{ inlineSize: (baseW * 52) / MASK, blockSize: (baseH * 52) / MASK, transform: `translate(${(offset.x * 52) / MASK}px, ${(offset.y * 52) / MASK}px) rotate(${rotation}deg) scale(${zoom})` }} />
                    </span>
                    <span className="bos-photo-thumb" data-shape={shape} style={{ inlineSize: 32, blockSize: 32 }}>
                      <img src={src} alt="" style={{ inlineSize: (baseW * 32) / MASK, blockSize: (baseH * 32) / MASK, transform: `translate(${(offset.x * 32) / MASK}px, ${(offset.y * 32) / MASK}px) rotate(${rotation}deg) scale(${zoom})` }} />
                    </span>
                    <span className="bos-photo-hint">{t('photo.liveThumb')}</span>
                  </div>

                  {!readOnly ? (
                    <div className="bos-photo-controls">
                      <label className="bos-photo-slider">
                        <span>{t('photo.zoom')}</span>
                        <span className="bos-photo-slider-row">
                          <ZoomOut size={14} aria-hidden="true" />
                          <input
                            type="range"
                            min={MIN_ZOOM}
                            max={MAX_ZOOM}
                            step={0.02}
                            value={zoom}
                            aria-label={t('photo.zoom')}
                            onChange={(e) => setZoom(Number(e.target.value))}
                          />
                          <ZoomIn size={14} aria-hidden="true" />
                        </span>
                      </label>

                      <div className="bos-photo-row">
                        <div className="bos-photo-group" role="group" aria-label={t('photo.rotate')}>
                          <Button size="sm" variant="outline" onClick={() => setRotation((r) => (r - 90 + 360) % 360)} aria-label={t('photo.rotateLeft')}>
                            <RotateCcw size={14} aria-hidden="true" />
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setRotation((r) => (r + 90) % 360)} aria-label={t('photo.rotateRight')}>
                            <RotateCw size={14} aria-hidden="true" />
                          </Button>
                          <Button size="sm" variant="ghost" onClick={reset} aria-label={t('photo.reset')}>
                            <Undo2 size={14} aria-hidden="true" />{t('photo.reset')}
                          </Button>
                        </div>

                        {allowShapeSwitch ? (
                          <div className="bos-photo-group" role="group" aria-label={t('photo.mask')}>
                            <Button size="sm" variant={shape === 'circle' ? 'default' : 'outline'} aria-pressed={shape === 'circle'} onClick={() => setShape('circle')} aria-label={t('photo.round')}>
                              <Circle size={14} aria-hidden="true" />
                            </Button>
                            <Button size="sm" variant={shape === 'square' ? 'default' : 'outline'} aria-pressed={shape === 'square'} onClick={() => setShape('square')} aria-label={t('photo.square')}>
                              <Square size={14} aria-hidden="true" />
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="bos-photo-note">{t('photo.pasteHint')}</p>
              )}

              {imgError ? <p className="bos-photo-err" role="alert">{imgError}</p> : null}

              {!readOnly && (onSave || onCancel) ? (
                <div className="bos-photo-actions">
                  {onCancel ? <Button size="sm" variant="ghost" onClick={onCancel}>{t('photo.cancel')}</Button> : null}
                  {onSave ? <Button size="sm" disabled={!src || saving || Boolean(imgError)} onClick={handleSave}>{saving ? t('photo.saving') : t('photo.save')}</Button> : null}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      )}
    </BosFrame>
  )
}
