// uihub: siso:bos-org-chart
// Who reports to whom, drawn with real SVG connecting lines: fold/unfold branches, zoom and pan by mouse, touch
// (drag + pinch), and keyboard (+/- / 0 / arrows), find a person to unfold their path and walk straight to them.
// On a phone (narrow container) it turns into a crisp indented tree with vertical connector rails.
import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type WheelEvent } from 'react'
import { useSized } from '../hooks/page.ts'
import { useNextFrame } from '../hooks/time.ts'
import { ChevronDown, ChevronRight, Maximize2, Minus, Plus, Search, X } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/ui'
import { Face, Scene } from '../art/index.ts'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import type { PersonPresence } from './model.ts'
import { PresenceLabel } from './profile-page.tsx'
import './profile.css'

export interface OrgNode {
  id: string
  managerId?: string | null
  name: string
  role: string
  team?: string
  place?: string
  avatar?: string
  presence?: PersonPresence
}

export interface OrgChartProps extends BosCommon {
  nodes: OrgNode[]
  /** Optional heading shown in the toolbar. */
  title?: string
  /** Initially selected person id. */
  selectedId?: string
  /** Called when a person card is clicked (double-click or Open button). */
  onOpen?: (node: OrgNode) => void
  /** Height of the desktop canvas viewport in px (defaults to filling available window height). */
  height?: number
}

const NODE_W = 208
const NODE_H = 84
const GAP_X = 28
const GAP_Y = 58
const PAD = 48

interface LayoutNode {
  node: OrgNode
  x: number
  y: number
  childCount: number
  depth: number
}
interface LayoutEdge {
  id: string
  fromId: string
  toId: string
  d: string
}

function buildIndex(nodes: OrgNode[]) {
  const byId = new Map<string, OrgNode>()
  const children = new Map<string, OrgNode[]>()
  for (const n of nodes) byId.set(n.id, n)
  const roots: OrgNode[] = []
  for (const n of nodes) {
    if (n.managerId && byId.has(n.managerId) && n.managerId !== n.id) {
      const list = children.get(n.managerId) ?? []
      list.push(n)
      children.set(n.managerId, list)
    } else {
      roots.push(n)
    }
  }
  return { byId, children, roots }
}

function computeLayout(nodes: OrgNode[], collapsed: ReadonlySet<string>) {
  const { byId, children, roots } = buildIndex(nodes)
  const widthMemo = new Map<string, number>()
  const visiting = new Set<string>()

  const subtreeW = (id: string): number => {
    const cached = widthMemo.get(id)
    if (cached !== undefined) return cached
    if (visiting.has(id)) return NODE_W
    visiting.add(id)
    const kids = collapsed.has(id) ? [] : (children.get(id) ?? [])
    if (!kids.length) {
      visiting.delete(id)
      widthMemo.set(id, NODE_W)
      return NODE_W
    }
    const totalKids = kids.reduce((sum, k) => sum + subtreeW(k.id), 0) + GAP_X * (kids.length - 1)
    const w = Math.max(NODE_W, totalKids)
    visiting.delete(id)
    widthMemo.set(id, w)
    return w
  }

  const placed: LayoutNode[] = []
  const edges: LayoutEdge[] = []
  const seen = new Set<string>()

  const place = (node: OrgNode, left: number, depth: number): number => {
    if (seen.has(node.id)) return left + NODE_W / 2
    seen.add(node.id)
    const w = subtreeW(node.id)
    const kids = collapsed.has(node.id) ? [] : (children.get(node.id) ?? [])
    const allKids = children.get(node.id) ?? []
    const x = left + (w - NODE_W) / 2
    const y = PAD + depth * (NODE_H + GAP_Y)
    placed.push({ node, x, y, childCount: allKids.length, depth })

    if (kids.length) {
      const totalKids = kids.reduce((sum, k) => sum + subtreeW(k.id), 0) + GAP_X * (kids.length - 1)
      let cursor = left + (w - totalKids) / 2
      const px = x + NODE_W / 2
      const py = y + NODE_H
      const midY = py + GAP_Y / 2
      for (const kid of kids) {
        const kw = subtreeW(kid.id)
        const kidCenter = place(kid, cursor, depth + 1)
        const ky = y + NODE_H + GAP_Y
        const dx = kidCenter - px
        const r = Math.min(10, Math.abs(dx) / 2, GAP_Y / 2 - 2)
        const d = Math.abs(dx) < 2
          ? `M ${px} ${py} V ${ky}`
          : `M ${px} ${py} V ${midY - r} Q ${px} ${midY} ${px + Math.sign(dx) * r} ${midY} H ${kidCenter - Math.sign(dx) * r} Q ${kidCenter} ${midY} ${kidCenter} ${midY + r} V ${ky}`
        edges.push({ id: `${node.id}->${kid.id}`, fromId: node.id, toId: kid.id, d })
        cursor += kw + GAP_X
      }
    }
    return x + NODE_W / 2
  }

  let cursor = PAD
  for (const root of roots) {
    place(root, cursor, 0)
    cursor += subtreeW(root.id) + GAP_X * 2
  }

  const maxX = placed.reduce((m, p) => Math.max(m, p.x + NODE_W + PAD), NODE_W + PAD * 2)
  const maxY = placed.reduce((m, p) => Math.max(m, p.y + NODE_H + PAD), NODE_H + PAD * 2)
  return { byId, children, roots, placed, edges, width: maxX, height: maxY }
}

function ancestorChain(id: string | null, byId: Map<string, OrgNode>): Set<string> {
  const out = new Set<string>()
  let cur = id ? byId.get(id) : undefined
  while (cur && !out.has(cur.id)) {
    out.add(cur.id)
    cur = cur.managerId ? byId.get(cur.managerId) : undefined
  }
  return out
}

export function OrgChart({ nodes, title, selectedId: initialSelected, onOpen, height, status, why, onRetry, readOnly, className }: OrgChartProps) {
  const stageFallbackH = height ?? 640
  const t = useBosT()
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [selectedId, setSelectedId] = useState<string | null>(initialSelected ?? null)
  const [query, setQuery] = useState('')
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ id: number; startX: number; startY: number; origX: number; origY: number } | null>(null)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinchDistRef = useRef<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const soon = useNextFrame()

  const layout = useMemo(() => computeLayout(nodes, collapsed), [nodes, collapsed])
  const highlight = useMemo(() => ancestorChain(selectedId, layout.byId), [selectedId, layout.byId])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return nodes.filter((n) => [n.name, n.role, n.team, n.place].some((v) => v?.toLowerCase().includes(q))).slice(0, 8)
  }, [nodes, query])

  const fitToStage = useCallback(() => {
    const el = stageRef.current
    if (!el || !layout.placed.length) return
    const rw = el.clientWidth || 900
    const rh = el.clientHeight || stageFallbackH
    const sx = rw / layout.width
    const sy = rh / layout.height
    const scale = Math.max(0.4, Math.min(1.12, Math.min(sx, sy) * 0.94))
    const x = (rw - layout.width * scale) / 2
    const y = Math.max(20, (rh - layout.height * scale) / 2)
    setView({ x, y, scale })
  }, [layout.placed.length, layout.width, layout.height, stageFallbackH])

  useSized(stageRef, () => { if (!dragRef.current) fitToStage() }, fitToStage)

  const walkTo = useCallback((target: OrgNode) => {
    const ancestors = new Set<string>()
    let cur = target.managerId ? layout.byId.get(target.managerId) : undefined
    while (cur && !ancestors.has(cur.id)) {
      ancestors.add(cur.id)
      cur = cur.managerId ? layout.byId.get(cur.managerId) : undefined
    }
    setCollapsed((prev) => {
      const next = new Set(prev)
      for (const a of ancestors) next.delete(a)
      return next
    })
    setSelectedId(target.id)
    setQuery('')
    soon(() => {
      const el = stageRef.current
      if (!el) return
      const fresh = computeLayout(nodes, (() => {
        const next = new Set(collapsed)
        for (const a of ancestors) next.delete(a)
        return next
      })())
      const p = fresh.placed.find((item) => item.node.id === target.id)
      if (!p) return
      const scale = Math.max(0.85, Math.min(1, view.scale))
      const x = (el.clientWidth || 900) / 2 - (p.x + NODE_W / 2) * scale
      const y = (el.clientHeight || stageFallbackH) / 2 - (p.y + NODE_H / 2) * scale
      setView({ x, y, scale })
    })
  }, [collapsed, stageFallbackH, layout.byId, nodes, view.scale])

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const zoomBy = (factor: number) => {
    setView((v) => {
      const nextScale = Math.max(0.3, Math.min(1.8, v.scale * factor))
      const el = stageRef.current
      const cx = (el?.clientWidth ?? 900) / 2
      const cy = (el?.clientHeight ?? stageFallbackH) / 2
      const ratio = nextScale / v.scale
      return { x: cx - (cx - v.x) * ratio, y: cy - (cy - v.y) * ratio, scale: nextScale }
    })
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, a')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size === 1) {
      dragRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, origX: view.x, origY: view.y }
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
      if (Number.isFinite(factor) && factor > 0.5 && factor < 2) zoomBy(factor)
      return
    }
    const drag = dragRef.current
    if (!drag || drag.id !== e.pointerId) return
    setView((v) => ({ ...v, x: drag.origX + (e.clientX - drag.startX), y: drag.origY + (e.clientY - drag.startY) }))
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
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      zoomBy(e.deltaY < 0 ? 1.12 : 0.89)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return
    const step = e.shiftKey ? 96 : 40
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.15) }
    else if (e.key === '-') { e.preventDefault(); zoomBy(0.87) }
    else if (e.key === '0') { e.preventDefault(); fitToStage() }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setView((v) => ({ ...v, x: v.x + step })) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setView((v) => ({ ...v, x: v.x - step })) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setView((v) => ({ ...v, y: v.y + step })) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setView((v) => ({ ...v, y: v.y - step })) }
  }

  const renderMobileBranch = (node: OrgNode, depth: number) => {
    const kids = layout.children.get(node.id) ?? []
    const isFolded = collapsed.has(node.id)
    const isHi = highlight.has(node.id)
    return (
      <li key={node.id} className="bos-org-tree-item" data-hi={isHi || undefined}>
        <div className="bos-org-tree-row" data-selected={selectedId === node.id || undefined}>
          {kids.length ? (
            <button type="button" className="bos-org-tree-toggle" aria-expanded={!isFolded} aria-label={isFolded ? t('org.unfold', { count: kids.length }) : t('org.fold')} onClick={() => toggleCollapse(node.id)}>
              {isFolded ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            </button>
          ) : (
            <span className="bos-org-tree-spacer" aria-hidden="true" />
          )}
          <button type="button" className="bos-org-tree-person" onClick={() => { setSelectedId(node.id); if (!readOnly) onOpen?.(node) }}>
            <Face name={node.name} src={node.avatar} size={32} />
            <span className="bos-org-tree-text">
              <Trunc className="bos-org-node-name">{node.name}</Trunc>
              <Trunc className="bos-org-node-role">{node.role}</Trunc>
            </span>
            {kids.length ? <span className="bos-org-count">{formatNumber(kids.length)}</span> : null}
          </button>
        </div>
        {kids.length && !isFolded && depth < 12 ? (
          <ul className="bos-org-tree-kids">{kids.map((kid) => renderMobileBranch(kid, depth + 1))}</ul>
        ) : null}
      </li>
    )
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('org.label')} height={stageFallbackH}>
      {() => (
        <section className={['bos bos-org', className].filter(Boolean).join(' ')} aria-label={title ?? t('org.title')}>
          <header className="bos-org-head">
            <div className="bos-org-titles">
              <h1 className="bos-org-title">{title ?? t('org.title')}</h1>
              <span className="bos-org-meta">{t('dir.count', { count: formatNumber(nodes.length) })}</span>
            </div>

            <div className="bos-org-tools">
              <div className="bos-org-find">
                <Search size={14} aria-hidden="true" className="bos-org-find-ic" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('org.find')}
                  aria-label={t('org.find')}
                />
                {query ? (
                  <button type="button" className="bos-org-find-x" onClick={() => setQuery('')} aria-label={t('dir.clear')}>
                    <X size={13} aria-hidden="true" />
                  </button>
                ) : null}
                {matches.length ? (
                  <ul className="bos-org-results" role="listbox" aria-label={t('org.results')}>
                    {matches.map((m) => (
                      <li key={m.id}>
                        <button type="button" onClick={() => walkTo(m)}>
                          <Face name={m.name} src={m.avatar} size={26} />
                          <span className="bos-org-res-text">
                            <Trunc className="bos-org-node-name">{m.name}</Trunc>
                            <Trunc className="bos-org-node-role">{m.role}</Trunc>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <div className="bos-org-zoom" role="group" aria-label={t('org.zoom')}>
                <Button size="sm" variant="outline" onClick={() => zoomBy(0.85)} aria-label={t('org.zoomOut')}><Minus size={14} aria-hidden="true" /></Button>
                <span className="bos-org-pct bos-num">{Math.round(view.scale * 100)}%</span>
                <Button size="sm" variant="outline" onClick={() => zoomBy(1.18)} aria-label={t('org.zoomIn')}><Plus size={14} aria-hidden="true" /></Button>
                <Button size="sm" variant="outline" onClick={fitToStage} aria-label={t('org.fit')} title={t('org.fit')}><Maximize2 size={14} aria-hidden="true" /></Button>
              </div>
            </div>
          </header>

          {!nodes.length ? (
            <div className="bos-dir-empty">
              <Scene name="team" width={150} />
              <p>{t('org.empty')}</p>
            </div>
          ) : (
            <>
              <div
                ref={stageRef}
                className="bos-org-stage"
                style={height != null ? { blockSize: height } : undefined}
                data-dragging={dragging || undefined}
                tabIndex={0}
                aria-label={t('org.canvasLabel')}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onWheel={onWheel}
                onKeyDown={onKeyDown}
              >
                <div
                  className="bos-org-world"
                  data-animate={!dragging || undefined}
                  style={{ inlineSize: layout.width, blockSize: layout.height, transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})` }}
                >
                  <svg className="bos-org-lines" width={layout.width} height={layout.height} aria-hidden="true">
                    {layout.edges.map((edge) => {
                      const active = highlight.has(edge.fromId) && highlight.has(edge.toId)
                      return <path key={edge.id} d={edge.d} data-active={active || undefined} />
                    })}
                  </svg>

                  {layout.placed.map(({ node, x, y, childCount }) => {
                    const isFolded = collapsed.has(node.id)
                    const isSelected = selectedId === node.id
                    const isHi = highlight.has(node.id)
                    return (
                      <div
                        key={node.id}
                        className="bos-org-node"
                        data-selected={isSelected || undefined}
                        data-hi={isHi || undefined}
                        style={{ insetInlineStart: x, insetBlockStart: y, inlineSize: NODE_W, blockSize: NODE_H }}
                      >
                        <button
                          type="button"
                          className="bos-org-node-body"
                          onClick={() => { setSelectedId(node.id); if (!readOnly) onOpen?.(node) }}
                        >
                          <Face name={node.name} src={node.avatar} size={38} />
                          <span className="bos-org-node-text">
                            <Trunc className="bos-org-node-name">{node.name}</Trunc>
                            <Trunc className="bos-org-node-role">{node.role}</Trunc>
                            {node.team || node.presence ? (
                              <span className="bos-org-node-sub">
                                {node.team ? <Trunc>{node.team}</Trunc> : null}
                                {node.presence ? <PresenceLabel presence={node.presence} compact /> : null}
                              </span>
                            ) : null}
                          </span>
                        </button>
                        {childCount > 0 ? (
                          <button
                            type="button"
                            className="bos-org-fold"
                            aria-expanded={!isFolded}
                            aria-label={isFolded ? t('org.unfold', { count: childCount }) : t('org.fold')}
                            onClick={() => toggleCollapse(node.id)}
                          >
                            <span>{formatNumber(childCount)}</span>
                            {isFolded ? <ChevronRight size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
                          </button>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>

              <ul className="bos-org-tree" aria-label={t('org.title')}>
                {layout.roots.map((root) => renderMobileBranch(root, 0))}
              </ul>
            </>
          )}
        </section>
      )}
    </BosFrame>
  )
}
