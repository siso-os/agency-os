// uihub: siso:bos-signature-pad
// Touch/pointer signature pad storing vector strokes, exporting clean SVG and PNG with undo/clear.
import { useRef, useState, type PointerEvent } from 'react'
import { Download, RotateCcw, Trash2 } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './forms.css'

export interface InkPoint { x: number; y: number }
export type InkStroke = InkPoint[]

const VIEW_W = 460
const VIEW_H = 150

function strokePath(stroke: InkStroke): string {
  if (!stroke.length) return ''
  const [first, ...rest] = stroke
  const fmt = (n: number) => Math.round(n * 10) / 10
  if (!rest.length) return `M ${fmt(first!.x)} ${fmt(first!.y)} l 0.1 0`
  return `M ${fmt(first!.x)} ${fmt(first!.y)} ` + rest.map((p) => `L ${fmt(p.x)} ${fmt(p.y)}`).join(' ')
}

/** Pure helper: convert recorded strokes to standalone SVG markup (empty string when unsigned). */
export function signatureToSvg(strokes: readonly InkStroke[], width = VIEW_W, height = VIEW_H): string {
  const valid = strokes.filter((s) => s.length > 0)
  if (!valid.length) return ''
  const paths = valid.map((s) => `<path d="${strokePath(s)}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${paths}</svg>`
}

/** Render recorded strokes to a PNG data URL in browsers with canvas support. */
export function signatureToPng(strokes: readonly InkStroke[], width = VIEW_W, height = VIEW_H, ink?: string): string | null {
  const valid = strokes.filter((s) => s.length > 0)
  if (!valid.length || typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = ink ?? (getComputedStyle(document.documentElement).getPropertyValue('--sys-ink').trim() || '#1c2128')
  for (const s of valid) {
    ctx.beginPath()
    ctx.moveTo(s[0]!.x, s[0]!.y)
    for (let i = 1; i < s.length; i++) ctx.lineTo(s[i]!.x, s[i]!.y)
    if (s.length === 1) ctx.lineTo(s[0]!.x + 0.1, s[0]!.y)
    ctx.stroke()
  }
  return canvas.toDataURL('image/png')
}

export interface SignaturePadProps extends BosCommon {
  strokes?: readonly InkStroke[]
  onChange?: (strokes: InkStroke[]) => void
  signer?: string
  fileName?: string
  /** Whoever signs has nothing to take away: no buttons for the files. */
  noFiles?: boolean
}

export function SignaturePad({
  strokes: controlled,
  onChange,
  signer,
  fileName = 'signature',
  noFiles,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: SignaturePadProps) {
  const t = useBosT()
  const [inner, setInner] = useState<InkStroke[]>([])
  const strokes = controlled ?? inner
  const drawing = useRef(false)
  const svgRef = useRef<SVGSVGElement>(null)

  const setStrokes = (next: InkStroke[]) => {
    if (!controlled) setInner(next)
    onChange?.(next)
  }

  const pointOf = (e: PointerEvent<SVGSVGElement>): InkPoint => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / (rect.width || 1)) * VIEW_W,
      y: ((e.clientY - rect.top) / (rect.height || 1)) * VIEW_H,
    }
  }

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (readOnly) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drawing.current = true
    setStrokes([...strokes, [pointOf(e)]])
  }

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drawing.current || readOnly || !strokes.length) return
    const last = strokes[strokes.length - 1]!
    setStrokes([...strokes.slice(0, -1), [...last, pointOf(e)]])
  }

  const onUp = () => { drawing.current = false }

  const dl = (href: string, ext: string) => {
    const a = document.createElement('a')
    a.href = href
    a.download = `${fileName}.${ext}`
    a.click()
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('sig.label')} height={190}>{() => (
      <div className={['bos bos-sig', className].filter(Boolean).join(' ')}>
        <div className="bos-sig-canvas">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            role="img"
            aria-label={signer ? `${t('sig.label')} — ${signer}` : t('sig.label')}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <line x1={24} y1={116} x2={VIEW_W - 24} y2={116} className="bos-sig-baseline" />
            {strokes.map((s, i) => <path key={i} d={strokePath(s)} className="bos-sig-stroke" />)}
          </svg>
          {!strokes.length && !readOnly ? <span className="bos-sig-hint">{t('sig.hint')}</span> : null}
        </div>
        <div className="bos-sig-bar">
          <span>
            {strokes.length ? t('sig.signed', { n: formatNumber(strokes.length) }) : t('sig.empty')}
            {signer ? ` · ${signer}` : ''}
          </span>
          <div className="bos-sig-btns">
            {!readOnly && strokes.length ? (
              <>
                <Button size="sm" variant="outline" onClick={() => setStrokes(strokes.slice(0, -1))}>
                  <RotateCcw aria-hidden="true" />{t('sig.undo')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setStrokes([])}>
                  <Trash2 aria-hidden="true" />{t('sig.clear')}
                </Button>
              </>
            ) : null}
            {strokes.length ? (
              <>
                {noFiles ? null : <><Button size="sm" variant="outline" onClick={() => {
                  const svg = signatureToSvg(strokes)
                  if (!svg) return
                  dl(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, 'svg')
                }}>
                  <Download aria-hidden="true" />{t('sig.downloadSvg')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => {
                  const png = signatureToPng(strokes)
                  if (png) dl(png, 'png')
                }}>
                  <Download aria-hidden="true" />{t('sig.downloadPng')}
                </Button></>}
              </>
            ) : null}
          </div>
        </div>
      </div>
    )}</BosFrame>
  )
}
