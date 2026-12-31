// uihub: siso:bos-colour-picker
// Shape from arc:color-picker (MIT), written again on --sys roles: saturation/brightness plane, hue slider, preset
// swatches, editable hex field, and live WCAG contrast readout against the surface background.
import { useMemo, useState, type PointerEvent } from 'react'
import { Input } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './forms.css'

export interface Hsv { h: number; s: number; v: number }
interface Rgb { r: number; g: number; b: number }

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
const byte = (c: number) => Math.round(clamp(c) * 255)
const hex2 = (c: number) => byte(c).toString(16).padStart(2, '0').toUpperCase()
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return { r: f(5), g: f(3), b: f(1) }
}

export function rgbToHsv({ r, g, b }: Rgb, fallbackHue = 0): Hsv {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  let h = fallbackHue
  if (d > 1e-6) {
    if (max === r) h = 60 * (((g - b) / d) % 6)
    else if (max === g) h = 60 * ((b - r) / d + 2)
    else h = 60 * ((r - g) / d + 4)
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

export function parseHex(raw: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw.trim())
  if (!m) return null
  const hex = m[1]!.length === 3 ? m[1]!.split('').map((c) => c + c).join('') : m[1]!
  return {
    r: parseInt(hex.slice(0, 2), 16) / 255,
    g: parseInt(hex.slice(2, 4), 16) / 255,
    b: parseInt(hex.slice(4, 6), 16) / 255,
  }
}

export function hsvToHex(hsv: Hsv): string {
  const { r, g, b } = hsvToRgb(hsv)
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`
}

export function contrastRatio(fgHex: string, bgHex: string): number {
  const fg = parseHex(fgHex)
  const bg = parseHex(bgHex)
  if (!fg || !bg) return 1
  const lum = (c: Rgb) => 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b)
  const a = lum(fg), b = lum(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

const DEFAULT_SWATCHES = ['#2F5BD3', '#1F6A8A', '#2C6E49', '#8A5A00', '#B3261E', '#5B6472', '#1C2128']

export interface ColourPickerProps extends BosCommon {
  value: string
  onChange: (hex: string) => void
  /** Background colour used for WCAG contrast calculation (defaults to white). */
  background?: string
  swatches?: readonly string[]
  label?: string
}

export function ColourPicker({
  value,
  onChange,
  background = '#FFFFFF',
  swatches = DEFAULT_SWATCHES,
  label,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: ColourPickerProps) {
  const t = useBosT()
  const [draft, setDraft] = useState(value)
  const [invalid, setInvalid] = useState(false)
  const hsv = useMemo(() => {
    const rgb = parseHex(value)
    return rgb ? rgbToHsv(rgb) : { h: 220, s: 0.7, v: 0.8 }
  }, [value])

  const ratio = contrastRatio(value, background)
  const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA Large' : 'Low'

  const updatePlane = (e: PointerEvent<HTMLDivElement>) => {
    if (readOnly) return
    const rect = e.currentTarget.getBoundingClientRect()
    const s = clamp((e.clientX - rect.left) / (rect.width || 1))
    const v = clamp(1 - (e.clientY - rect.top) / (rect.height || 1))
    const next = hsvToHex({ h: hsv.h, s, v })
    setDraft(next)
    setInvalid(false)
    onChange(next)
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={label ?? t('col.label')} height={260}>{() => (
      <div className={['bos bos-col', className].filter(Boolean).join(' ')} role="group" aria-label={label ?? t('col.label')}>
        <div
          className="bos-col-plane"
          aria-label={t('col.sat')}
          style={{ background: `linear-gradient(to top, black, transparent), linear-gradient(to right, white, hsl(${Math.round(hsv.h)} 100% 50%))` }}
          onPointerDown={(e) => { if (readOnly) return; e.currentTarget.setPointerCapture?.(e.pointerId); updatePlane(e) }}
          onPointerMove={(e) => { if (e.buttons === 1) updatePlane(e) }}
        >
          <span
            className="bos-col-thumb"
            style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: value }}
          />
        </div>
        <input
          type="range"
          className="bos-col-hue"
          min={0}
          max={360}
          aria-label={t('col.hue')}
          value={Math.round(hsv.h)}
          disabled={readOnly}
          onChange={(e) => {
            const next = hsvToHex({ ...hsv, h: Number(e.target.value) })
            setDraft(next)
            setInvalid(false)
            onChange(next)
          }}
        />
        <div className="bos-col-row">
          <span className="bos-col-swatch" style={{ background: value }} aria-hidden="true" />
          <Input
            aria-label={t('col.hex')}
            value={invalid ? draft : value}
            readOnly={readOnly}
            onChange={(e) => {
              const raw = e.target.value
              setDraft(raw)
              const parsed = parseHex(raw)
              if (parsed) {
                setInvalid(false)
                onChange(hsvToHex(rgbToHsv(parsed, hsv.h)))
              } else {
                setInvalid(true)
              }
            }}
          />
        </div>
        <div className="bos-col-swatches" role="group" aria-label={t('col.presets')}>
          {swatches.map((hex) => (
            <button
              key={hex}
              type="button"
              className="bos-col-dot"
              style={{ background: hex }}
              aria-label={hex}
              aria-pressed={hex.toUpperCase() === value.toUpperCase()}
              disabled={readOnly}
              onClick={() => { setDraft(hex.toUpperCase()); setInvalid(false); onChange(hex.toUpperCase()) }}
            />
          ))}
        </div>
        <p className="bos-col-meta" data-err={invalid}>
          {invalid ? t('col.invalid') : t('col.contrast', { ratio: ratio.toFixed(1), grade })}
        </p>
      </div>
    )}</BosFrame>
  )
}
