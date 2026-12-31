// origin: SISO component library, revision 28ce326f2ae7 packages/ui/packages/siso-charts/src/extra/heatmap-matrix.tsx (siso-vendor siso:heatmap-matrix, 2026-11-07)
// uihub: siso:charts
// Recoded from LiveDocs heatmap-chart

import { getLocale, intlLocale } from '../../../i18n/i18n.ts'
import { useId, useRef, useState, type KeyboardEvent } from "react"
import { useKitT } from '../../../i18n/charts.ts'

import { cn } from "../lib/utils"

export interface LibMatrixHeatmapProps {
  rows: string[]
  cols: string[]
  /** Non-negative values, indexed by row then column. Missing/invalid cells show No data. */
  values: number[][]
  tone: "red" | "amber" | "blue"
  caption: string
  valueLabel: string
}

const palettes = {
  red: ["color-mix(in oklab, var(--sys-crit) 16%, var(--sys-surface))", "color-mix(in oklab, var(--sys-crit) 37%, var(--sys-surface))", "color-mix(in oklab, var(--sys-crit) 58%, var(--sys-surface))", "color-mix(in oklab, var(--sys-crit) 79%, var(--sys-surface))", "color-mix(in oklab, var(--sys-crit) 100%, var(--sys-surface))"],
  amber: ["color-mix(in oklab, var(--sys-action) 16%, var(--sys-surface))", "color-mix(in oklab, var(--sys-action) 37%, var(--sys-surface))", "color-mix(in oklab, var(--sys-action) 58%, var(--sys-surface))", "color-mix(in oklab, var(--sys-action) 79%, var(--sys-surface))", "color-mix(in oklab, var(--sys-action) 100%, var(--sys-surface))"],
  blue: ["color-mix(in oklab, var(--sys-info) 16%, var(--sys-surface))", "color-mix(in oklab, var(--sys-info) 37%, var(--sys-surface))", "color-mix(in oklab, var(--sys-info) 58%, var(--sys-surface))", "color-mix(in oklab, var(--sys-info) 79%, var(--sys-surface))", "color-mix(in oklab, var(--sys-info) 100%, var(--sys-surface))"],
} as const
const format = (value: number) => value.toLocaleString(intlLocale(getLocale()), { maximumFractionDigits: 2 })

export function LibMatrixHeatmap({ rows, cols, values, tone, caption, valueLabel }: LibMatrixHeatmapProps) {
  const t = useKitT()
  const id = useId()
  const host = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const [cursor, setCursor] = useState(0)
  const [dismissed, setDismissed] = useState(false)
  const [point, setPoint] = useState({ left: 0, top: 0 })
  const cells = rows.flatMap((row, r) => cols.map((col, c) => {
    const raw = values[r]?.[c]
    return { row, col, value: typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw : null }
  }))
  const max = cells.reduce((peak, cell) => Math.max(peak, cell.value ?? 0), 0)
  const share = (value: number) => max > 0 ? value / max : 0
  const percent = (value: number) => `${format(share(value) * 100)}%`
  const activeIndex = dismissed ? null : hovered ?? focused
  const active = activeIndex === null ? undefined : cells[activeIndex]
  const colors = palettes[tone]
  const template = `minmax(7rem, 1.5fr) repeat(${cols.length}, minmax(3.5rem, 1fr))`

  function place(element: HTMLButtonElement) {
    const bounds = element.getBoundingClientRect()
    const box = host.current?.getBoundingClientRect()
    if (box) setPoint({ left: Math.max(0, Math.min(bounds.left - box.left, box.width - 224)), top: bounds.bottom - box.top + 8 })
    setDismissed(false)
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const col = index % cols.length
    let next = index
    if (event.key === "ArrowRight") next = col < cols.length - 1 ? index + 1 : index
    else if (event.key === "ArrowLeft") next = col > 0 ? index - 1 : index
    else if (event.key === "ArrowDown") next = index + cols.length < cells.length ? index + cols.length : index
    else if (event.key === "ArrowUp") next = index >= cols.length ? index - cols.length : index
    else if (event.key === "Home") next = event.ctrlKey ? 0 : index - col
    else if (event.key === "End") next = event.ctrlKey ? cells.length - 1 : index - col + cols.length - 1
    else if (event.key === "Escape") { setDismissed(true); return }
    else return
    event.preventDefault()
    setCursor(next)
    host.current?.querySelector<HTMLButtonElement>(`[data-cell="${next}"]`)?.focus()
  }

  return (
    <section aria-labelledby={`${id}-caption`} className="w-full min-w-0 rounded-2xl border border-(--sys-line) bg-(--sys-surface) p-5 text-(--sys-ink)">
      <h3 id={`${id}-caption`} className="mb-5 text-sm font-medium">{caption}</h3>
      {!cells.length ? <p className="text-sm text-(--sys-ink-muted)">{t('empty.data')}</p> : (
        <>
          <p id={`${id}-help`} className="sr-only">{t('chart.matrixKeys')}</p>
          <div ref={host} className="relative">
            <div className="overflow-x-auto p-1" onScroll={() => setDismissed(true)}>
              <div role="grid" aria-label={caption} aria-describedby={`${id}-help`} aria-rowcount={rows.length + 1} aria-colcount={cols.length + 1} className="space-y-1.5" style={{ minWidth: 112 + cols.length * 62 }}>
                <div role="row" className="grid items-end gap-1.5" style={{ gridTemplateColumns: template }}>
                  <span role="columnheader"><span className="sr-only">{t('chart.row')}</span></span>
                  {cols.map((col, c) => <span key={c} role="columnheader" className="pb-2 text-center text-xs text-(--sys-ink-muted)">{col}</span>)}
                </div>
                {rows.map((row, r) => (
                  <div key={r} role="row" className="grid items-center gap-1.5" style={{ gridTemplateColumns: template }}>
                    <span role="rowheader" className="pr-2 text-xs text-(--sys-ink-muted)">{row}</span>
                    {cols.map((_, c) => {
                      const index = r * cols.length + c
                      const cell = cells[index]!
                      const value = cell.value
                      const level = value === null || value === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(share(value) * 4)))
                      const detail = value === null ? t('chart.noData') : t('heatmap_matrix.text1', { value1: format(value), value2: percent(value) })
                      return (
                        <div key={c} role="gridcell">
                          <button type="button" data-cell={index}
                            tabIndex={index === Math.min(cursor, cells.length - 1) ? 0 : -1}
                            aria-label={`${cell.row}, ${cell.col}: ${valueLabel}: ${detail}`}
                            aria-describedby={activeIndex === index ? `${id}-tooltip` : undefined}
                            className={cn("h-9 w-full rounded-md text-xs font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-(--sys-focus) focus-visible:ring-offset-2 focus-visible:ring-offset-(--sys-surface)", activeIndex === index && "ring-2 ring-(--sys-ink)")}
                            style={value === null ? { backgroundColor: "var(--sys-ink)", color: "var(--sys-surface)" } : { backgroundColor: colors[level] }}
                            onMouseEnter={(event) => { setHovered(index); place(event.currentTarget) }}
                            onMouseLeave={() => setHovered(null)}
                            onFocus={(event) => { setFocused(index); setCursor(index); place(event.currentTarget) }}
                            onBlur={() => setFocused(null)}
                            onClick={(event) => { event.currentTarget.focus(); place(event.currentTarget) }}
                            onKeyDown={(event) => navigate(event, index)}>
                            {/* The number in ink on a chip of the card colour: written straight on a shade, ink or the
                                card colour falls under 4.5:1 between the fourth and fifth shade in every tone and theme. */}
                            {value === null ? "–" : <span className="rounded bg-card px-1 text-card-foreground">{format(value)}</span>}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
            {active && (
              <div id={`${id}-tooltip`} role="tooltip" className="pointer-events-none absolute z-50 w-56 max-w-full rounded-xl border border-(--sys-line) bg-(--sys-surface) p-3 text-xs shadow-xl" style={point}>
                <div className="mb-2 font-medium break-words">{active.row} · {active.col}</div>
                <div className="flex justify-between gap-4"><span className="text-(--sys-ink-muted)">{valueLabel}</span><span className="tabular-nums">{active.value === null ? t('chart.noData') : format(active.value)}</span></div>
                <div className="mt-1 flex justify-between gap-4"><span className="text-(--sys-ink-muted)">{t('chart.vsHighest')}</span><span className="tabular-nums">{active.value === null ? t('chart.unavailable') : percent(active.value)}</span></div>
                <div className="mt-2 text-(--sys-ink-muted)">{t('chart.matrixMax')} {format(max)}</div>
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-(--sys-ink-muted)">
            <span>{t('chart.cellHint')}</span>
            <div className="flex items-center gap-1" aria-label={t('heatmap.scale', { max: format(max) })}>
              <span className="mr-1">0</span>
              {colors.map((color) => <span key={color} aria-hidden="true" className="size-3 rounded-sm" style={{ backgroundColor: color }} />)}
              <span className="ml-1">{format(max)}</span>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
