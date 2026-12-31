// origin: local:packages/ui/ours/price-label/BarcodeSvg.tsx (ported for bos/src/shop).
// Crisp SVG Code 128 B/C and EAN-13 bars as a single path, always dark bars on a light ground for scanners.
import type { CSSProperties } from 'react'
import { code128Modules, ean13Check, ean13Modules, pickSymbology, runs, type Symbology } from './barcode.ts'

export interface BarcodeSvgProps {
  code: string
  symbology?: Symbology
  barHeight?: number
  showText?: boolean
  className?: string
  style?: CSSProperties
}

export function BarcodeSvg({ code, symbology, barHeight = 40, showText = true, className, style }: BarcodeSvgProps) {
  const sym = symbology ?? pickSymbology(code)
  let modules: string
  try {
    // A maker's twelve digits have their check digit already: they are the same thirteen with a nought before them.
    modules = sym === 'ean13' ? ean13Modules(/^\d{12}$/.test(code) && ean13Check(`0${code.slice(0, 11)}`) === Number(code[11]) ? `0${code}` : code) : code128Modules(code)
  } catch {
    return <span className={['bos-shop-mono', className].filter(Boolean).join(' ')} style={style}>{code}</span>
  }
  const quiet = sym === 'ean13' ? 9 : 10
  const w = modules.length + quiet * 2
  const h = barHeight + (showText ? 11 : 0)
  const d = runs(modules).map(([x, n]) => `M${x + quiet} 0h${n}v${barHeight}h-${n}z`).join('')
  return (
    <span className={['bos-barcode', className].filter(Boolean).join(' ')} style={style}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={code} preserveAspectRatio="xMidYMid meet" shapeRendering="crispEdges">
        <rect width={w} height={h} fill="white" />
        <path d={d} fill="black" />
        {showText ? <text x={w / 2} y={h - 1} textAnchor="middle" fontSize="9.5" fontFamily="ui-monospace,Menlo,monospace" fill="black">{code}</text> : null}
      </svg>
    </span>
  )
}
