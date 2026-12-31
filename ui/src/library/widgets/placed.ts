// uihub: siso:widgets
import {
  defaultWidgetLayout, moveWidget, type WidgetLayout, type WidgetPlacementDefinition, type WidgetSize,
} from './layout.js';

function decode(raw: unknown): Partial<Record<keyof WidgetLayout, unknown>> {
  if (typeof raw === 'string') {
    if (raw.length > 100_000) return {};
    try { raw = JSON.parse(raw); } catch { return {}; }
  }
  if (Array.isArray(raw)) return { order: raw };
  if (!raw || typeof raw !== 'object') return {};
  if ('version' in raw && raw.version !== 1) return {};
  return raw;
}

/** Recover a saved board (JSON, partial layout or ID list) without weakening strict layout imports. */
export function readPlaced(raw: unknown, defs: readonly WidgetPlacementDefinition[]): WidgetLayout {
  const defaults = defaultWidgetLayout(defs);
  const saved = decode(raw);
  const catalog = new Map(defs.map(def => [def.id, def]));
  const order = new Set<string>();
  if (Array.isArray(saved.order)) {
    for (const id of saved.order) if (catalog.has(id)) order.add(id);
  }

  // A missing widget inherits its catalog visibility. An explicit hidden
  // list can also restore a previously enabled, default-off widget.
  const hidden = new Set(Array.isArray(saved.hidden) ? saved.hidden : defaults.hidden);
  for (const id of defaults.hidden) if (!order.has(id)) hidden.add(id);
  for (const id of defaults.order) order.add(id);

  const sizes: [string, WidgetSize][] = [];
  if (saved.sizes && typeof saved.sizes === 'object' && !Array.isArray(saved.sizes)) {
    for (const [id, size] of Object.entries(saved.sizes)) {
      if (catalog.get(id)?.sizes?.includes(size)) sizes.push([id, size]);
    }
  }
  return {
    version: 1, order: [...order],
    hidden: defaults.order.filter(id => hidden.has(id) && !catalog.get(id)!.locked),
    sizes: Object.fromEntries(sizes),
  };
}

/** Edits take a recovered layout and leave the caller's snapshot intact. */
export function placedEdits(defs: readonly WidgetPlacementDefinition[]) {
  const catalog = new Map(defs.map(def => [def.id, def]));
  return {
    reorder(layout: WidgetLayout, id: string, index: number): WidgetLayout {
      if (!layout.order.includes(id) || !Number.isInteger(index)) return layout;
      return moveWidget(layout, id, Math.max(0, Math.min(layout.order.length - 1, index)));
    },
    toggle(layout: WidgetLayout, id: string): WidgetLayout {
      const def = catalog.get(id);
      if (!def || def.locked) return layout;
      const hidden = layout.hidden.includes(id) ? layout.hidden.filter(item => item !== id) : [...layout.hidden, id];
      return { ...layout, hidden };
    },
    resize(layout: WidgetLayout, id: string, size?: WidgetSize): WidgetLayout {
      const def = catalog.get(id);
      if (!def || (size !== undefined && !def.sizes?.includes(size))) return layout;
      if (size !== undefined) return { ...layout, sizes: { ...layout.sizes, [id]: size } };
      const sizes = { ...layout.sizes };
      delete sizes[id];
      return { ...layout, sizes };
    },
    reset: () => defaultWidgetLayout(defs),
  };
}
