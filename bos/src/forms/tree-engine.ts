// origin: ours/category-picker/tree.ts, hardened so multi-node cycles (A -> B -> A) also promote cleanly to roots.
// Pure flat-list tree helpers: orphans and loops become roots, accent-insensitive search keeps ancestors,
// compact tri-state selection, and keyboard-order visible row flattening.

export interface TreeItem {
  id: string
  parentId?: string | null
  label: string
  count?: number
  disabled?: boolean
}

export interface TreeModel {
  byId: Map<string, TreeItem>
  /** Normalized safe parent per node (null for roots, orphans, and cycle-breakers). */
  parentOf: Map<string, string | null>
  children: Map<string | null, string[]>
  roots: string[]
}

const fold = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim()

/** Detect whether walking up from `start` reaches a cycle back to `id` (or any already-seen node). */
function formsCycle(startId: string, candidateParent: string, byId: ReadonlyMap<string, TreeItem>): boolean {
  const seen = new Set<string>([startId])
  let cur: string | null | undefined = candidateParent
  while (cur && byId.has(cur)) {
    if (seen.has(cur)) return true
    seen.add(cur)
    cur = byId.get(cur)?.parentId
  }
  return false
}

/**
 * Build a safe forest from a flat list of nodes.
 * - Missing parents (orphans) become roots.
 * - Self-loops (A -> A) become roots.
 * - Multi-node cycles (A -> B -> A): any node whose ancestor chain loops back is promoted to a root so zero nodes are lost.
 */
export function buildTree(nodes: readonly TreeItem[]): TreeModel {
  const byId = new Map<string, TreeItem>()
  for (const n of nodes) if (!byId.has(n.id)) byId.set(n.id, n)

  const parentOf = new Map<string, string | null>()
  const children = new Map<string | null, string[]>()
  const roots: string[] = []

  for (const n of byId.values()) {
    const raw = n.parentId ?? null
    const validParent =
      raw && byId.has(raw) && raw !== n.id && !formsCycle(n.id, raw, byId) ? raw : null
    parentOf.set(n.id, validParent)
  }

  // Ensure every node is reachable from a root (if a pure cycle like A->B->A made both loop, promote the first encountered).
  const reachable = new Set<string>()
  const walk = (id: string) => {
    if (reachable.has(id)) return
    reachable.add(id)
    for (const n of byId.values()) {
      if (parentOf.get(n.id) === id) walk(n.id)
    }
  }
  for (const n of byId.values()) {
    if (parentOf.get(n.id) === null) walk(n.id)
  }
  for (const n of byId.values()) {
    if (!reachable.has(n.id)) {
      parentOf.set(n.id, null)
      walk(n.id)
    }
  }

  for (const n of byId.values()) {
    const p = parentOf.get(n.id) ?? null
    const list = children.get(p) ?? []
    list.push(n.id)
    children.set(p, list)
    if (p === null) roots.push(n.id)
  }

  return { byId, parentOf, children, roots }
}

export function ancestors(t: TreeModel, id: string): string[] {
  const out: string[] = []
  const seen = new Set<string>([id])
  let p = t.parentOf.get(id) ?? null
  while (p && t.byId.has(p) && !seen.has(p)) {
    out.unshift(p)
    seen.add(p)
    p = t.parentOf.get(p) ?? null
  }
  return out
}

export function descendants(t: TreeModel, id: string): string[] {
  const out: string[] = []
  const seen = new Set<string>([id])
  const stack = [...(t.children.get(id) ?? [])]
  while (stack.length) {
    const x = stack.shift()!
    if (seen.has(x)) continue
    seen.add(x)
    out.push(x)
    stack.push(...(t.children.get(x) ?? []))
  }
  return out
}

/** Human-readable path: "Drinks > Tea > Green". */
export function pathOf(t: TreeModel, id: string, sep = ' > '): string {
  return [...ancestors(t, id), id].map((x) => t.byId.get(x)?.label ?? x).join(sep)
}

/** Accent-insensitive search across full paths; keeps ancestors of every hit visible. */
export function searchTree(t: TreeModel, q: string): { visible: Set<string>; hits: Set<string> } | null {
  const words = fold(q).split(/\s+/).filter(Boolean)
  if (!words.length) return null
  const hits = new Set<string>()
  const visible = new Set<string>()
  for (const [id] of t.byId) {
    const hay = fold(pathOf(t, id, ' '))
    if (words.every((w) => hay.includes(w))) {
      hits.add(id)
      visible.add(id)
      for (const a of ancestors(t, id)) visible.add(a)
    }
  }
  return { visible, hits }
}

export type TreeCheck = 'on' | 'off' | 'some'

export function checkState(t: TreeModel, selected: ReadonlySet<string>, id: string): TreeCheck {
  if (selected.has(id) || ancestors(t, id).some((a) => selected.has(a))) return 'on'
  const kids = t.children.get(id) ?? []
  if (!kids.length) return 'off'
  const states = kids.map((k) => checkState(t, selected, k))
  return states.every((s) => s === 'on') ? 'on' : states.some((s) => s !== 'off') ? 'some' : 'off'
}

export function compactSelection(t: TreeModel, selected: ReadonlySet<string>): Set<string> {
  const next = new Set(selected)
  let changed = true
  while (changed) {
    changed = false
    for (const [p, kids] of t.children) {
      if (p == null || next.has(p) || !kids.length) continue
      if (kids.every((k) => next.has(k))) {
        for (const k of kids) next.delete(k)
        next.add(p)
        changed = true
      }
    }
  }
  return next
}

export function toggleSelection(t: TreeModel, selected: ReadonlySet<string>, id: string): Set<string> {
  const on = checkState(t, selected, id) === 'on'
  const next = new Set(selected)
  if (!on) {
    next.add(id)
    for (const d of descendants(t, id)) next.delete(d)
  } else {
    next.delete(id)
    for (const d of descendants(t, id)) next.delete(d)
    const anc = ancestors(t, id)
    const carrier = anc.find((a) => next.has(a))
    if (carrier) {
      next.delete(carrier)
      const path = [...anc.slice(anc.indexOf(carrier)), id]
      for (let i = 0; i < path.length - 1; i++) {
        for (const k of t.children.get(path[i]!) ?? []) {
          if (k !== path[i + 1]) next.add(k)
        }
      }
    }
  }
  return compactSelection(t, next)
}

export function expandSelection(t: TreeModel, selected: ReadonlySet<string>): Set<string> {
  const out = new Set<string>()
  for (const id of selected) {
    out.add(id)
    for (const d of descendants(t, id)) out.add(d)
  }
  return out
}

export interface VisibleTreeRow {
  id: string
  item: TreeItem
  depth: number
  hasChildren: boolean
  expanded: boolean
  parentId: string | null
}

/** Flatten visible rows in exact keyboard-traversal order. */
export function visibleRows(
  t: TreeModel,
  expanded: ReadonlySet<string>,
  filter?: ReadonlySet<string> | null,
): VisibleTreeRow[] {
  const out: VisibleTreeRow[] = []
  const visit = (id: string, depth: number, parentId: string | null) => {
    if (filter && !filter.has(id)) return
    const item = t.byId.get(id)
    if (!item) return
    const kids = (t.children.get(id) ?? []).filter((k) => !filter || filter.has(k))
    const isOpen = !!filter || expanded.has(id)
    out.push({ id, item, depth, hasChildren: kids.length > 0, expanded: isOpen, parentId })
    if (kids.length > 0 && isOpen) {
      for (const k of kids) visit(k, depth + 1, id)
    }
  }
  for (const r of t.roots) visit(r, 0, null)
  return out
}
