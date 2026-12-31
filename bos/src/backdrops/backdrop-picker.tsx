// uihub: siso:bos-backdrop-picker
// Choose a backdrop: live previews in three groups (drawn, pictures, yours), custom upload by drop/paste/file/link,
// draggable focus point on pictures, dim/blur/motion sliders over a mini copy of a real page, and back to automatic.
import { useCallback, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react'
import { useFileUrls } from '../hooks/page.ts'
import { Check, FileImage, Link2, Pause, Play, RotateCcw, SlidersHorizontal, Target, Trash2, TriangleAlert, Upload, X } from 'lucide-react'
import { Badge, Button, Input, TabPanel, Tabs, getLocale } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { GROUNDS, type KitPicture } from '../pictures/index.ts'
import { autoBackdrop } from './auto-backdrop.ts'
import { Backdrop } from './backdrop.tsx'
import { DRAWN_GROUNDS, BACKDROP_TONES, clamp, clampFocus, type BackdropTone, type BackdropValue, type DrawnGroundName } from './types.ts'
import './backdrops.css'

export interface BackdropPickerProps extends BosCommon {
  /** Currently chosen backdrop; omit or pass null when automatic is active. */
  value: BackdropValue | null
  /** Called whenever the user picks a ground, uploads a picture, or adjusts dim/blur/motion/focus. */
  onChange?: (next: BackdropValue) => void
  /** Resets to automatic choice (`useAutoBackdrop`). */
  onAuto?: () => void
  /** Uploads a dropped/pasted/picked image file and resolves with its URL. */
  onUpload?: (file: File) => Promise<string>
  /** Extra picture choices already saved by this person or workspace. */
  customPictures?: KitPicture[]
  /** Override the catalogue list (defaults to `GROUNDS` from `bos/src/pictures`). */
  pictures?: KitPicture[]
  /** Trade/look/person passed to automatic preview when `value` is null. */
  auto?: { trade?: string; look?: string; person?: string; now?: Date | string | number }
  /** Heading shown inside the live mini page preview. */
  previewTitle?: string
  /** Optional subtitle inside the live mini page preview. */
  previewNote?: string
}

type GroupTab = 'drawn' | 'pictures' | 'yours'

const isSafeUrl = (raw: string): boolean => {
  const trimmed = raw.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:') || trimmed.startsWith('/')) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function BackdropPicker({
  value,
  onChange,
  onAuto,
  onUpload,
  customPictures = [],
  pictures = GROUNDS,
  auto,
  previewTitle,
  previewNote,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: BackdropPickerProps): ReactElement {
  const t = useBosT()
  const locale = getLocale()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const focusPadRef = useRef<HTMLDivElement | null>(null)
  const files = useFileUrls()

  const [tab, setTab] = useState<GroupTab>(value?.kind === 'picture' ? (pictures.some((p) => p.url === value.url) ? 'pictures' : 'yours') : 'drawn')
  const [added, setAdded] = useState<KitPicture[]>([]), [dropped, setDropped] = useState<string[]>([])
  const yours = [...added, ...customPictures.filter((p) => !added.some((own) => own.url === p.url))].filter((p) => !dropped.includes(p.url))
  const keep = (entry: KitPicture) => { setAdded((prev) => [entry, ...prev.filter((p) => p.url !== entry.url)]); setDropped((prev) => prev.filter((url) => url !== entry.url)) }
  const [linkUrl, setLinkUrl] = useState('')
  const [draggingFile, setDraggingFile] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [draggingFocus, setDraggingFocus] = useState(false)

  const fallbackAuto = autoBackdrop(auto)
  const active: BackdropValue = value ?? fallbackAuto
  const isAuto = value == null
  const dim = clamp(active.dim ?? 0, 0, 1)
  const blur = clamp(active.blur ?? 0, 0, 24)
  const moving = Boolean(active.moving)
  const tone: BackdropTone = active.kind === 'picture' ? 'wash' : active.tone ?? 'paper'
  const focus = active.kind === 'picture' ? clampFocus(active.focus) : ([0.5, 0.5] as [number, number])

  const emit = useCallback((next: BackdropValue) => {
    if (readOnly) return
    onChange?.(next)
  }, [onChange, readOnly])

  const selectDrawn = (name: DrawnGroundName) => {
    emit({ kind: 'drawn', name, tone, dim: 0, blur: 0, moving })
  }

  const selectPlain = () => {
    emit({ kind: 'plain', tone, dim: 0, blur: 0, moving: false })
  }

  const selectPicture = (pic: KitPicture) => {
    emit({ kind: 'picture', url: pic.url, focus: [0.5, 0.5], side: pic.side, dim: 0, blur: 0, moving: false })
  }

  const handleFile = useCallback(async (file: File | null | undefined) => {
    if (!file || readOnly) return
    if (!file.type.startsWith('image/')) {
      setUploadError(t('picker.badFile'))
      return
    }
    setUploadError(null)
    setUploading(true)
    try {
      let url: string
      if (onUpload) {
        url = await onUpload(file)
      } else {
        url = files.open(file)
      }
      if (!isSafeUrl(url)) throw new Error('unsafe')
      const entry: KitPicture = {
        name: file.name || t('picker.customLabel'),
        url,
        side: 'dark',
        about: { vi: file.name || t('picker.customLabel'), en: file.name || t('picker.customLabel') },
      }
      keep(entry)
      setTab('yours')
      emit({ kind: 'picture', url, focus: [0.5, 0.5], dim: 0.24, blur: 0, moving: false })
    } catch {
      setUploadError(t('picker.uploadFailed'))
    } finally {
      setUploading(false)
    }
  }, [emit, onUpload, readOnly, t])

  const handleLinkSubmit = () => {
    if (readOnly) return
    const trimmed = linkUrl.trim()
    if (!isSafeUrl(trimmed)) {
      setUploadError(t('picker.badLink'))
      return
    }
    setUploadError(null)
    const entry: KitPicture = {
      name: trimmed.split('/').pop()?.split('?')[0] || t('picker.customLabel'),
      url: trimmed,
      side: 'dark',
      about: { vi: trimmed, en: trimmed },
    }
    keep(entry)
    setLinkUrl('')
    emit({ kind: 'picture', url: trimmed, focus: [0.5, 0.5], dim: 0.24, blur: 0, moving: false })
  }

  const removeCustom = (url: string) => {
    if (readOnly) return
    setDropped((prev) => [...prev, url])
    if (active.kind === 'picture' && active.url === url) {
      if (onAuto) onAuto()
      else emit(fallbackAuto)
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDraggingFile(false)
    if (readOnly) return
    const file = event.dataTransfer.files?.[0]
    if (file) void handleFile(file)
  }

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    if (readOnly) return
    const items = event.clipboardData?.items
    if (!items) return
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item && item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          event.preventDefault()
          void handleFile(file)
          return
        }
      }
    }
  }

  const updateFocusFromPoint = (clientX: number, clientY: number) => {
    if (readOnly || active.kind !== 'picture') return
    const pad = focusPadRef.current
    if (!pad) return
    const rect = pad.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const x = clamp((clientX - rect.left) / rect.width, 0, 1)
    const y = clamp((clientY - rect.top) / rect.height, 0, 1)
    emit({ ...active, focus: [Math.round(x * 100) / 100, Math.round(y * 100) / 100] })
  }

  const onFocusPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (readOnly || active.kind !== 'picture') return
    event.currentTarget.setPointerCapture(event.pointerId)
    setDraggingFocus(true)
    updateFocusFromPoint(event.clientX, event.clientY)
  }

  const onFocusPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggingFocus) return
    updateFocusFromPoint(event.clientX, event.clientY)
  }

  const onFocusKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (readOnly || active.kind !== 'picture') return
    const step = event.shiftKey ? 0.1 : 0.04
    let [x, y] = focus
    if (event.key === 'ArrowLeft') x = clamp(x - step, 0, 1)
    else if (event.key === 'ArrowRight') x = clamp(x + step, 0, 1)
    else if (event.key === 'ArrowUp') y = clamp(y - step, 0, 1)
    else if (event.key === 'ArrowDown') y = clamp(y + step, 0, 1)
    else return
    event.preventDefault()
    emit({ ...active, focus: [Math.round(x * 100) / 100, Math.round(y * 100) / 100] })
  }

  const activeName =
    active.kind === 'plain'
      ? t('picker.plain')
      : active.kind === 'drawn'
        ? t(`ground.${active.name}`)
        : [...pictures, ...yours].find((p) => p.url === active.url)?.name ?? t('picker.customLabel')

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('picker.label')} height={420}>
      {() => (
        <div
          className={['bos bos-picker', className].filter(Boolean).join(' ')}
          onPaste={handlePaste}
        >
          <div className="bos-picker-stage">
            <div className="bos-picker-mini-wrap">
              <Backdrop value={active} quiet="start" preview className="bos-picker-mini">
                <div className="bos-picker-mini-shell">
                  <div className="bos-picker-mini-top">
                    <span className="bos-picker-mini-dot" aria-hidden="true" />
                    <span className="bos-picker-mini-bar" aria-hidden="true" />
                    {isAuto ? <Badge variant="secondary">{t('picker.autoBadge')}</Badge> : null}
                  </div>
                  <div className="bos-picker-mini-main">
                    <strong className="bos-picker-mini-title">{previewTitle ?? t('picker.previewTitle')}</strong>
                    <span className="bos-picker-mini-note">{previewNote ?? t('picker.previewNote')}</span>
                    <div className="bos-picker-mini-cards" aria-hidden="true">
                      <span />
                      <span />
                    </div>
                  </div>
                </div>
              </Backdrop>
              {active.kind === 'picture' && !readOnly ? (
                <div
                  ref={focusPadRef}
                  className="bos-picker-focus"
                  role="application"
                  tabIndex={0}
                  aria-label={t('picker.focusLabel')}
                  onPointerDown={onFocusPointerDown}
                  onPointerMove={onFocusPointerMove}
                  onPointerUp={() => setDraggingFocus(false)}
                  onPointerCancel={() => setDraggingFocus(false)}
                  onKeyDown={onFocusKeyDown}
                >
                  <span
                    className="bos-picker-focus-pin"
                    style={{ insetInlineStart: `${focus[0] * 100}%`, insetBlockStart: `${focus[1] * 100}%` }}
                  >
                    <Target size={16} aria-hidden="true" />
                  </span>
                </div>
              ) : null}
            </div>

            <div className="bos-picker-meta">
              <div className="bos-picker-current">
                <span className="bos-picker-current-label">{t('picker.current')}</span>
                <b>{activeName}</b>
              </div>
              {!readOnly && (onAuto || !isAuto) ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isAuto}
                  onClick={() => {
                    if (onAuto) onAuto()
                    else emit(fallbackAuto)
                  }}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  {t('picker.backAuto')}
                </Button>
              ) : null}
            </div>

            <div className="bos-picker-controls" aria-label={t('picker.controls')}>
              {active.kind !== 'picture' ? (
                <div className="bos-picker-tones" role="radiogroup" aria-label={t('picker.tone')}>
                  {BACKDROP_TONES.map((name) => (
                    <button
                      key={name}
                      type="button"
                      role="radio"
                      aria-checked={tone === name}
                      className="bos-picker-tone"
                      data-tone={name}
                      disabled={readOnly}
                      onClick={() => emit({ ...active, tone: name })}
                    >
                      <span aria-hidden="true" />
                      {t(`picker.tone.${name}`)}
                    </button>
                  ))}
                </div>
              ) : null}
              <label className="bos-picker-slider">
                <span>
                  <SlidersHorizontal size={13} aria-hidden="true" />
                  {t('picker.dim')}
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={2}
                  value={Math.round(dim * 100)}
                  disabled={readOnly}
                  aria-label={t('picker.dim')}
                  onChange={(event) => emit({ ...active, dim: Number(event.target.value) / 100 })}
                />
                <output className="bos-num">{Math.round(dim * 100)}%</output>
              </label>

              <label className="bos-picker-slider">
                <span>{t('picker.blur')}</span>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={Math.round(blur)}
                  disabled={readOnly}
                  aria-label={t('picker.blur')}
                  onChange={(event) => emit({ ...active, blur: Number(event.target.value) })}
                />
                <output className="bos-num">{Math.round(blur)} px</output>
              </label>

              <div className="bos-picker-motion-row">
                <span>{t('picker.motion')}</span>
                <Button
                  type="button"
                  size="sm"
                  variant={moving ? 'default' : 'outline'}
                  disabled={readOnly}
                  aria-pressed={moving}
                  onClick={() => emit({ ...active, moving: !moving })}
                >
                  {moving ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
                  {moving ? t('picker.motionOn') : t('picker.motionOff')}
                </Button>
              </div>
              {active.kind === 'picture' ? (
                <p className="bos-picker-hint">
                  <Target size={13} aria-hidden="true" />
                  {t('picker.focusHint')}
                </p>
              ) : null}
            </div>
          </div>

          <div className="bos-picker-shelf">
            <Tabs
              value={tab}
              onValueChange={(next) => setTab(next as GroupTab)}
              label={t('picker.label')}
              items={[
                { value: 'drawn', label: t('picker.tabDrawn'), count: DRAWN_GROUNDS.length + 1 },
                { value: 'pictures', label: t('picker.tabPictures'), count: pictures.length },
                { value: 'yours', label: t('picker.tabYours'), count: yours.length || undefined },
              ]}
            >
              <TabPanel value="drawn">
                <div className="bos-picker-grid" role="group" aria-label={t('picker.tabDrawn')}>
                  <button
                    type="button"
                    className="bos-picker-tile"
                    aria-pressed={active.kind === 'plain'}
                    disabled={readOnly}
                    onClick={selectPlain}
                  >
                    <Backdrop value={{ kind: 'plain', tone }} preview className="bos-picker-swatch" />
                    <span className="bos-picker-tile-name">{t('picker.plain')}</span>
                    {active.kind === 'plain' ? <span className="bos-picker-check" aria-hidden="true"><Check size={12} /></span> : null}
                  </button>
                  {DRAWN_GROUNDS.map((name) => {
                    const selected = active.kind === 'drawn' && active.name === name
                    return (
                      <button
                        key={name}
                        type="button"
                        className="bos-picker-tile"
                        aria-pressed={selected}
                        disabled={readOnly}
                        onClick={() => selectDrawn(name)}
                      >
                        <Backdrop value={{ kind: 'drawn', name, tone, moving: false }} preview className="bos-picker-swatch" />
                        <span className="bos-picker-tile-name">{t(`ground.${name}`)}</span>
                        {selected ? <span className="bos-picker-check" aria-hidden="true"><Check size={12} /></span> : null}
                      </button>
                    )
                  })}
                </div>
              </TabPanel>

              <TabPanel value="pictures">
                {pictures.length ? (
                  <div className="bos-picker-grid" role="group" aria-label={t('picker.tabPictures')}>
                    {pictures.map((pic) => {
                      const selected = active.kind === 'picture' && active.url === pic.url
                      const label = locale === 'en' ? pic.about.en : pic.about.vi
                      return (
                        <button
                          key={pic.url}
                          type="button"
                          className="bos-picker-tile"
                          aria-pressed={selected}
                          disabled={readOnly}
                          title={label}
                          onClick={() => selectPicture(pic)}
                        >
                          <Backdrop value={{ kind: 'picture', url: pic.url, side: pic.side }} preview className="bos-picker-swatch" />
                          <span className="bos-picker-tile-name">{pic.name}</span>
                          {selected ? <span className="bos-picker-check" aria-hidden="true"><Check size={12} /></span> : null}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="bos-picker-empty">
                    <FileImage size={20} aria-hidden="true" />
                    <p>{t('picker.noPictures')}</p>
                    <Button type="button" size="sm" variant="outline" onClick={() => setTab('yours')}>
                      <Upload size={14} aria-hidden="true" />
                      {t('picker.goUpload')}
                    </Button>
                  </div>
                )}
              </TabPanel>

              <TabPanel value="yours">
                {!readOnly ? (
                  <div className="bos-picker-upload-box">
                    <div
                      className={['bos-picker-drop', draggingFile && 'is-over'].filter(Boolean).join(' ')}
                      onDragOver={(event) => { event.preventDefault(); setDraggingFile(true) }}
                      onDragLeave={() => setDraggingFile(false)}
                      onDrop={handleDrop}
                    >
                      <Upload size={18} aria-hidden="true" />
                      <div className="bos-picker-drop-copy">
                        <b>{uploading ? t('picker.uploading') : t('picker.dropTitle')}</b>
                        <span>{t('picker.dropHint')}</span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={uploading}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {t('picker.chooseFile')}
                      </Button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(event) => {
                          void handleFile(event.currentTarget.files?.[0])
                          event.currentTarget.value = ''
                        }}
                      />
                    </div>

                    <form
                      className="bos-picker-link"
                      onSubmit={(event) => {
                        event.preventDefault()
                        handleLinkSubmit()
                      }}
                    >
                      <Link2 size={15} aria-hidden="true" />
                      <Input
                        type="url"
                        value={linkUrl}
                        placeholder={t('picker.linkPlaceholder')}
                        aria-label={t('picker.linkLabel')}
                        onChange={(event) => {
                          setLinkUrl(event.target.value)
                          if (uploadError) setUploadError(null)
                        }}
                      />
                      <Button type="submit" size="sm" variant="outline">{t('picker.useLink')}</Button>
                    </form>

                    {uploadError ? (
                      <p className="bos-picker-err" role="alert">
                        <TriangleAlert size={14} aria-hidden="true" />
                        <span>{uploadError}</span>
                        <button type="button" className="bos-picker-err-close" onClick={() => setUploadError(null)} aria-label={t('picker.dismiss')}>
                          <X size={13} aria-hidden="true" />
                        </button>
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {yours.length ? (
                  <div className="bos-picker-grid" role="group" aria-label={t('picker.tabYours')}>
                    {yours.map((pic) => {
                      const selected = active.kind === 'picture' && active.url === pic.url
                      return (
                        <div key={pic.url} className="bos-picker-tile-wrap">
                          <button
                            type="button"
                            className="bos-picker-tile"
                            aria-pressed={selected}
                            disabled={readOnly}
                            onClick={() => selectPicture(pic)}
                          >
                            <Backdrop value={{ kind: 'picture', url: pic.url, side: pic.side }} preview className="bos-picker-swatch" />
                            <span className="bos-picker-tile-name">{pic.name}</span>
                            {selected ? <span className="bos-picker-check" aria-hidden="true"><Check size={12} /></span> : null}
                          </button>
                          {!readOnly ? (
                            <button
                              type="button"
                              className="bos-picker-remove"
                              aria-label={t('picker.remove', { name: pic.name })}
                              onClick={() => removeCustom(pic.url)}
                            >
                              <Trash2 size={12} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="bos-picker-none">{t('picker.noYours')}</p>
                )}
              </TabPanel>
            </Tabs>
          </div>
        </div>
      )}
    </BosFrame>
  )
}
