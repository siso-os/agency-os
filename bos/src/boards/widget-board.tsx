// uihub: siso:bos-widget-board
// A 12-column board a person arranges: drag to move by mouse, touch or keyboard (with a spoken result), sizes S, M, L
// and tall, fold, hide, add from a live mini-preview gallery (saying why an unavailable one cannot be added), 8-second
// undo, and reset. Packing honours each widget's minWidth so a card changes shape instead of squeezing.
import { useCallback, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { useSized } from '../hooks/page.ts'
import { useTimer } from '../hooks/time.ts'
import { ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronUp, ChevronsUpDown, EyeOff, GripVertical, Lock, Plus, RotateCcw, Undo2 } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { defaultBoardLayout, mergeBoardLayout, moveBoardItem, packBoardLayout, type BoardLayout, type BoardLayoutStore, type BoardWidgetDef, type BoardWidgetSize } from './board-layout.ts'
import './boards.css'

export interface WidgetBoardProps extends BosCommon {
  /** Page heading for the board. */
  title?: string
  /** Optional quiet one-line subtitle (e.g. "Updated 5m ago · Sales view"). */
  subtitle?: string
  /** Optional single-number band placed above the grid (single numbers stay in a band, never lonely grid cells). */
  band?: ReactNode
  /** Registered widgets. Each renders its own data source and fails/retries independently. */
  widgets: readonly BoardWidgetDef[]
  /** Controlled plain layout object. */
  value?: BoardLayout
  /** Called whenever the layout changes. */
  onChange?: (next: BoardLayout) => void
  /** Optional browser storage adapter (e.g. `localBoardStore('key')`). No storage is touched without it. */
  store?: BoardLayoutStore
  /** Optional toolbar control on the right (e.g. period picker). */
  toolbar?: ReactNode
  /** Gap between cards in px (default 16). */
  gap?: number
}

const ALL_SIZES: readonly BoardWidgetSize[] = ['S', 'M', 'L', 'tall']
const UNDO_MS = 8000

export function WidgetBoard({ title, subtitle, band, widgets, value, onChange, store, toolbar, gap = 16, status, why, onRetry, readOnly, className }: WidgetBoardProps) {
  const t = useBosT()
  const [internal, setInternal] = useState<BoardLayout>(() => mergeBoardLayout(value ?? store?.read() ?? null, widgets))
  const layout = useMemo(() => mergeBoardLayout(value ?? internal, widgets), [value, internal, widgets])

  const [history, setHistory] = useState<{ prev: BoardLayout; note: string } | null>(null)
  const undoTimer = useTimer()
  const [announcement, setAnnouncement] = useState('')
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)

  const gridRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1200)
  useSized(gridRef, (el) => { const next = Math.round(el.clientWidth || 0); if (next > 0) setWidth(next) })

  const isPhone = width > 0 && width <= 640

  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const dragStartRef = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null)

  const say = useCallback((text: string) => setAnnouncement(text), [])

  const commit = useCallback((next: BoardLayout, note: string, clearStore = false) => {
    setHistory({ prev: layout, note })
    undoTimer.start(() => setHistory(null), UNDO_MS)
    if (value === undefined) setInternal(next)
    if (clearStore) store?.clear?.()
    else store?.write(next)
    onChange?.(next)
    say(note)
  }, [layout, value, store, onChange, say])

  const undo = useCallback(() => {
    if (!history) return
    undoTimer.stop()
    const prev = history.prev
    setHistory(null)
    if (value === undefined) setInternal(prev)
    store?.write(prev)
    onChange?.(prev)
    say(t('wboard.undone'))
  }, [history, value, store, onChange, say, t])

  const defsById = useMemo(() => new Map(widgets.map((w) => [w.id, w])), [widgets])
  const hiddenSet = useMemo(() => new Set(layout.hidden), [layout.hidden])
  const foldedSet = useMemo(() => new Set(layout.folded), [layout.folded])
  const visibleIds = useMemo(() => layout.order.filter((id) => defsById.has(id) && !hiddenSet.has(id)), [layout.order, defsById, hiddenSet])
  const hiddenDefs = useMemo(() => widgets.filter((w) => hiddenSet.has(w.id) || Boolean(w.unavailable)), [widgets, hiddenSet])
  const addableCount = hiddenDefs.filter((w) => !w.unavailable && hiddenSet.has(w.id)).length

  const packed = useMemo(() => packBoardLayout(visibleIds, widgets, layout.sizes, width, gap), [visibleIds, widgets, layout.sizes, width, gap])

  const setSize = useCallback((id: string, size: BoardWidgetSize) => {
    const def = defsById.get(id)
    if (!def) return
    const next: BoardLayout = { ...layout, sizes: { ...layout.sizes, [id]: size } }
    commit(next, t('wboard.resized', { name: def.title, size: t(`wboard.size_${size}`) }))
  }, [defsById, layout, commit, t])

  const toggleFold = useCallback((id: string) => {
    const def = defsById.get(id)
    if (!def || def.foldable === false) return
    const isFolded = foldedSet.has(id)
    const folded = isFolded ? layout.folded.filter((x) => x !== id) : [...layout.folded, id]
    commit({ ...layout, folded }, t(isFolded ? 'wboard.expanded' : 'wboard.folded', { name: def.title }))
  }, [defsById, foldedSet, layout, commit, t])

  const hideWidget = useCallback((id: string) => {
    const def = defsById.get(id)
    if (!def || def.locked) return
    const hidden = [...new Set([...layout.hidden, id])]
    commit({ ...layout, hidden }, t('wboard.hidden', { name: def.title }))
  }, [defsById, layout, commit, t])

  const addWidget = useCallback((id: string) => {
    const def = defsById.get(id)
    if (!def || def.unavailable) return
    const hidden = layout.hidden.filter((x) => x !== id)
    commit({ ...layout, hidden }, t('wboard.added', { name: def.title }))
    setGalleryOpen(false)
  }, [defsById, layout, commit, t])

  const resetLayout = useCallback(() => {
    const fresh = defaultBoardLayout(widgets)
    commit(fresh, t('wboard.resetDone'), true)
    setGalleryOpen(false)
  }, [widgets, commit, t])

  const moveById = useCallback((id: string, toVisibleIndex: number) => {
    const def = defsById.get(id)
    if (!def) return
    const clampedVis = Math.max(0, Math.min(visibleIds.length - 1, toVisibleIndex))
    const currentVis = visibleIds.indexOf(id)
    if (currentVis === -1 || currentVis === clampedVis) return
    const targetId = visibleIds[clampedVis]!
    const toOrderIndex = layout.order.indexOf(targetId)
    const order = moveBoardItem(layout.order, id, toOrderIndex)
    commit({ ...layout, order }, t('wboard.moved', { name: def.title, pos: clampedVis + 1, total: visibleIds.length }))
  }, [defsById, visibleIds, layout, commit, t])

  // Pointer drag (mouse + touch) on the grip button; a short tap opens the menu instead.
  const onHandlePointerDown = useCallback((id: string, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (readOnly || e.button > 0) return
    dragStartRef.current = { id, x: e.clientX, y: e.clientY, moved: false }
    const target = e.currentTarget
    const onMove = (ev: PointerEvent) => {
      const start = dragStartRef.current
      if (!start) return
      const dist = Math.hypot(ev.clientX - start.x, ev.clientY - start.y)
      if (!start.moved && dist > 6) {
        start.moved = true
        setDraggingId(start.id)
        setOpenMenuId(null)
        try { target.setPointerCapture(ev.pointerId) } catch { /* ignore */ }
      }
      if (!start.moved) return
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-board-cell]')
      const hovered = el?.dataset.boardCell ?? null
      setOverId(hovered && hovered !== start.id ? hovered : null)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      const start = dragStartRef.current
      dragStartRef.current = null
      setDraggingId(null)
      if (start?.moved) {
        setOverId((dest) => {
          if (dest && dest !== start.id) {
            const destIdx = visibleIds.indexOf(dest)
            if (destIdx !== -1) moveById(start.id, destIdx)
          }
          return null
        })
      } else {
        setOverId(null)
        setOpenMenuId((cur) => (cur === id ? null : id))
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }, [readOnly, visibleIds, moveById])

  const effectiveStatus = status == null || status === 'ready' ? (widgets.length ? status : 'empty') : status

  return (
    <BosFrame status={effectiveStatus} why={why} onRetry={onRetry} label={t('wboard.label')} height={420}>
      {() => (
        <div className={['bos bos-wboard', className].filter(Boolean).join(' ')} data-phone={isPhone || undefined}>
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>

          {(title || subtitle || toolbar || !readOnly) ? (
            <header className="bos-wboard-head">
              <div className="bos-wboard-title">
                {title ? <h1>{title}</h1> : null}
                {subtitle ? <p>{subtitle}</p> : null}
              </div>
              <div className="bos-wboard-tools">
                {toolbar}
                {!readOnly ? (
                  <>
                    {history ? (
                      <Button size="sm" variant="outline" onClick={undo}>
                        <Undo2 aria-hidden="true" />
                        {t('wboard.undo')}
                      </Button>
                    ) : null}
                    <Button size="sm" variant="outline" onClick={resetLayout}>
                      <RotateCcw aria-hidden="true" />
                      {t('wboard.reset')}
                    </Button>
                    <Button size="sm" onClick={() => setGalleryOpen(true)}>
                      <Plus aria-hidden="true" />
                      {t('wboard.add')}
                      {addableCount > 0 ? <span className="bos-wboard-count">{addableCount}</span> : null}
                    </Button>
                  </>
                ) : null}
              </div>
            </header>
          ) : null}

          {band ? <div className="bos-wboard-band">{band}</div> : null}

          {!visibleIds.length ? (
            <div className="bos-wboard-empty">
              <p>{t('wboard.allHidden')}</p>
              {!readOnly ? (
                <div className="bos-wboard-empty-actions">
                  <Button size="sm" onClick={() => setGalleryOpen(true)}><Plus aria-hidden="true" />{t('wboard.add')}</Button>
                  <Button size="sm" variant="outline" onClick={resetLayout}><RotateCcw aria-hidden="true" />{t('wboard.reset')}</Button>
                </div>
              ) : null}
            </div>
          ) : (
            <div ref={gridRef} className="bos-wboard-grid" style={{ gap }} role="list" aria-label={title ?? t('wboard.label')}>
              {visibleIds.map((id, idx) => {
                const def = defsById.get(id)!
                const cell = packed[id] ?? { id, span: 6, rows: 1, shape: 'wide' as const, adapted: false }
                const pickedSize = layout.sizes[id] ?? def.size ?? 'M'
                const folded = foldedSet.has(id) && def.foldable !== false
                const allowedSizes = def.sizes ?? ALL_SIZES
                const isDragging = draggingId === id
                const isOver = overId === id

                return (
                  <article
                    key={id}
                    role="listitem"
                    data-board-cell={id}
                    data-span={cell.span}
                    data-rows={cell.rows}
                    data-shape={cell.shape}
                    data-folded={folded || undefined}
                    data-dragging={isDragging || undefined}
                    data-over={isOver || undefined}
                    className="bos-wcard"
                    style={isPhone ? undefined : {
                      gridColumn: `span ${cell.span} / span ${cell.span}`,
                      gridRow: cell.rows > 1 ? `span ${cell.rows} / span ${cell.rows}` : undefined,
                    }}
                  >
                    <header className="bos-wcard-head">
                      {!readOnly ? (
                        <DropdownMenu open={openMenuId === id} onOpenChange={(o) => setOpenMenuId(o ? id : null)}>
                          <DropdownMenuTrigger
                            render={
                              <button
                                type="button"
                                className="bos-wcard-grip"
                                aria-label={t('wboard.handleLabel', { name: def.title })}
                                onPointerDown={(e) => onHandlePointerDown(id, e)}
                                onClick={(e) => { if (e.detail === 0) setOpenMenuId((cur) => (cur === id ? null : id)) }}
                                onKeyDown={(e) => {
                                  if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); moveById(id, idx - 1) }
                                  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); moveById(id, idx + 1) }
                                }}
                              />
                            }
                          >
                            <GripVertical aria-hidden="true" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" sideOffset={6}>
                            <DropdownMenuGroup>
                              <DropdownMenuLabel>{def.title}</DropdownMenuLabel>
                              {!isPhone && allowedSizes.length > 1 ? (
                                <DropdownMenuRadioGroup value={pickedSize} onValueChange={(v) => setSize(id, v as BoardWidgetSize)}>
                                  {allowedSizes.map((s) => (
                                    <DropdownMenuRadioItem key={s} value={s}>{t(`wboard.size_${s}`)}</DropdownMenuRadioItem>
                                  ))}
                                </DropdownMenuRadioGroup>
                              ) : null}
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem disabled={idx === 0} onClick={() => moveById(id, idx - 1)}>
                              <ChevronUp aria-hidden="true" />{t('wboard.moveUp')}
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={idx === visibleIds.length - 1} onClick={() => moveById(id, idx + 1)}>
                              <ChevronDown aria-hidden="true" />{t('wboard.moveDown')}
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={idx === 0} onClick={() => moveById(id, 0)}>
                              <ArrowUpToLine aria-hidden="true" />{t('wboard.moveFirst')}
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={idx === visibleIds.length - 1} onClick={() => moveById(id, visibleIds.length - 1)}>
                              <ArrowDownToLine aria-hidden="true" />{t('wboard.moveLast')}
                            </DropdownMenuItem>
                            {def.foldable !== false ? (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => toggleFold(id)}>
                                  <ChevronsUpDown aria-hidden="true" />{t(folded ? 'wboard.unfold' : 'wboard.fold')}
                                </DropdownMenuItem>
                              </>
                            ) : null}
                            <DropdownMenuSeparator />
                            {def.locked ? (
                              <DropdownMenuItem disabled><Lock aria-hidden="true" />{t('wboard.locked')}</DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem onClick={() => hideWidget(id)}><EyeOff aria-hidden="true" />{t('wboard.hide')}</DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}

                      <div className="bos-wcard-meta">
                        <h2><Trunc>{def.title}</Trunc></h2>
                        {def.source && !folded ? <p><Trunc>{def.source}</Trunc></p> : null}
                      </div>

                      <div className="bos-wcard-actions">
                        {def.action && !folded ? def.action : null}
                        {!readOnly && def.foldable !== false ? (
                          <button type="button" className="bos-wcard-fold" aria-expanded={!folded} aria-label={t(folded ? 'wboard.unfold' : 'wboard.fold')} onClick={() => toggleFold(id)}>
                            {folded ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
                          </button>
                        ) : null}
                      </div>
                    </header>

                    {folded ? null : (
                      <div className="bos-wcard-body">
                        <BosFrame status={def.status} why={def.why} onRetry={def.onRetry} label={def.title.toLowerCase()} height={def.height ?? 140}>
                          {() => def.render({ size: pickedSize, span: cell.span, shape: cell.shape, folded, isPhone })}
                        </BosFrame>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}

          {history && !readOnly ? (
            <div className="bos-wboard-toast" role="status">
              <span>{history.note}</span>
              <Button size="sm" variant="outline" onClick={undo}><Undo2 aria-hidden="true" />{t('wboard.undo')}</Button>
            </div>
          ) : null}

          <Dialog open={galleryOpen} onOpenChange={setGalleryOpen}>
            <DialogContent className="bos-wgallery-dialog">
              <DialogHeader>
                <DialogTitle>{t('wboard.galleryTitle')}</DialogTitle>
              </DialogHeader>
              {!hiddenDefs.length ? (
                <p className="bos-wgallery-empty">{t('wboard.galleryAllOn')}</p>
              ) : (
                <div className="bos-wgallery-grid">
                  {hiddenDefs.map((w) => {
                    const disabled = Boolean(w.unavailable)
                    const isHidden = hiddenSet.has(w.id)
                    return (
                      <button
                        key={w.id}
                        type="button"
                        disabled={disabled || !isHidden}
                        className="bos-wgallery-item"
                        data-unavailable={disabled || undefined}
                        onClick={() => addWidget(w.id)}
                      >
                        <div className="bos-wgallery-preview" aria-hidden="true">
                          <div className="bos-wgallery-scale">
                            {w.preview ? w.preview() : w.render({ size: 'S', span: 4, shape: 'compact', folded: false, isPhone: false })}
                          </div>
                        </div>
                        <div className="bos-wgallery-info">
                          <strong>{w.title}</strong>
                          <span>{w.unavailable ?? w.description ?? w.source ?? ''}</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
              <div className="bos-wgallery-foot">
                <Button size="sm" variant="outline" onClick={resetLayout}><RotateCcw aria-hidden="true" />{t('wboard.reset')}</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </BosFrame>
  )
}
