// @vitest-environment jsdom
// From ui/: ../node_modules/.bin/vitest run test/widgets.test.ts
import { createElement as h } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import {
  WidgetBoundary, defaultWidgetLayout, packLayout, placedEdits, readPlaced,
  validateWidgetLayout, type WidgetPlacementDefinition,
} from '../src/library/widgets/index.js';

describe('packLayout', () => {
  it('keeps designer pairs, fills trailing space and wraps in order', () => {
    const spans = { a: 8, b: 4, c: 5, d: 3, e: 6 };
    const result = packLayout(['a', 'b', 'c', 'd', 'e'] as const, id => spans[id], () => 1);
    expect(result).toEqual({ spans: { a: 8, b: 4, c: 5, d: 7, e: 12 }, rows: {} });
    expect(packLayout([], () => 1, () => 1)).toEqual({ spans: {}, rows: {} });
  });

  it('borrows from the card with the most spare columns and accounts for gaps', () => {
    // 12 tracks of 90px plus 11 gutters of 10px. Four tracks fit exactly 390px.
    const measure = (width: number) => packLayout(['a', 'b', 'c'], () => 4,
      id => id === 'a' ? width : id === 'b' ? 390 : 190, undefined, { width: 1190, gap: 10 });
    expect(measure(390).spans).toEqual({ a: 4, b: 4, c: 4 });
    expect(measure(391).spans).toEqual({ a: 5, b: 4, c: 3 });
    expect(measure(590).spans).toEqual({ a: 6, b: 4, c: 2 });
    expect(measure(591).spans).toEqual({ a: 7, b: 5, c: 12 });
  });

  it('treats arbitrary catalog IDs as keys, including when a row span is absent', () => {
    const result = packLayout(['__proto__', 'constructor'], () => 6, () => 1);
    expect(result.spans['__proto__']).toBe(6);
    expect(result.rows['constructor'] ?? 1).toBe(1);
  });

  it('reserves columns beside a two-row tile and releases them when the next card cannot fit', () => {
    const pack = (min: number) => packLayout(['tall', 'top', 'bottom'], id => id === 'tall' ? 8 : 4,
      id => id === 'bottom' ? min : 1, id => id === 'tall' ? 2 : 1);
    expect(pack(4)).toEqual({ spans: { tall: 8, top: 4, bottom: 4 }, rows: { tall: 2 } });
    expect(pack(5)).toEqual({ spans: { tall: 8, top: 4, bottom: 12 }, rows: {} });
  });

  it('does not count disconnected gaps around a tall middle tile as one opening', () => {
    const pack = (minimum: number) => packLayout(['a', 'b', 'c', 'd', 'e'], () => 4,
      id => id === 'd' ? minimum : 1, id => id === 'b' ? 2 : 1);
    expect(pack(4).rows).toEqual({ b: 2 });
    expect(pack(7)).toEqual({ spans: { a: 4, b: 4, c: 4, d: 7, e: 5 }, rows: {} });
  });

  it.each([0, 320, 600])('stacks at %ipx even for oversized content', width => {
    expect(packLayout(['a', 'b'], () => 6, id => id === 'a' ? 0 : 1700, () => 2, { width }))
      .toEqual({ spans: { a: 12, b: 12 }, rows: {} });
  });

  it('never overflows, leaves a gap or violates a feasible minimum across measured widths', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
    const request = { a: 4, b: 8, c: -2, d: 5.1, e: 3, f: 22 };
    const min = { a: 260, b: 400, c: 90, d: 550, e: 180, f: 4000 };
    for (let width = 601; width <= 1600; width += 13) {
      const { spans } = packLayout(ids, id => request[id], id => min[id], undefined, { width });
      let used = 0;
      for (const id of ids) {
        const span = spans[id]!;
        expect(Number.isInteger(span)).toBe(true);
        expect((width + 16) * span / 12 - 16).toBeGreaterThanOrEqual(Math.min(min[id], width));
        used += span;
        expect(used).toBeLessThanOrEqual(12);
        if (used === 12) used = 0;
      }
      expect(used).toBe(0);
    }
  });
});

const catalog: WidgetPlacementDefinition[] = [
  { id: 'pin', band: 'work', span: 4, locked: true },
  { id: 'list', band: 'work', span: 8, sizes: ['M', 'L'] },
  { id: 'new', band: 'work', span: 6 },
  { id: 'extra', band: 'detail', span: 6, defaultOn: false },
];

describe('readPlaced', () => {
  it.each(['{', 'null', null, 3, '{"version":2,"order":["list"]}', { order: 1, hidden: {}, sizes: [] }])(
    'recovers defaults for an unreadable or unsupported layout (%j)', raw => {
      expect(readPlaced(raw, catalog)).toEqual(defaultWidgetLayout(catalog));
    });

  it('keeps the first known occurrence, appends new defaults and repairs fields independently', () => {
    const raw = JSON.stringify({
      version: 1, order: ['gone', 'list', null, 'list', 'pin', 2],
      hidden: ['gone', 'pin', 'list', 'list'], sizes: { list: 'M', pin: 'XL', gone: 'M', new: 4 },
    });
    const layout = readPlaced(raw, catalog);
    expect(layout).toEqual({
      version: 1, order: ['list', 'pin', 'new', 'extra'], hidden: ['list', 'extra'], sizes: { list: 'M' },
    });
    expect(validateWidgetLayout(layout, catalog)).toEqual(layout);
    expect(readPlaced(JSON.stringify(layout), catalog)).toEqual(layout);
  });

  it('respects an enabled optional widget and repairs partial ID lists', () => {
    expect(readPlaced({ order: ['extra'], hidden: [] }, catalog).hidden).toEqual([]);
    expect(readPlaced(['list', 'list', 'old'], catalog).order).toEqual(['list', 'pin', 'new', 'extra']);
    expect(readPlaced({ sizes: { list: 'XL' } }, catalog).sizes).toEqual({});
  });
});

describe('placedEdits', () => {
  it('moves, hides, shows, sizes and resets without writing into previous snapshots', () => {
    const edit = placedEdits(catalog);
    const original = edit.reset();
    Object.freeze(original.order);
    Object.freeze(original.hidden);
    Object.freeze(original.sizes);
    Object.freeze(original);
    const moved = edit.reorder(original, 'list', -1);
    const hidden = edit.toggle(moved, 'list');
    const sized = edit.resize(hidden, 'list', 'M');
    expect(moved.order).toEqual(['list', 'pin', 'new', 'extra']);
    expect(moved.hidden).toEqual(['extra']);
    expect(hidden.hidden).toEqual(['extra', 'list']);
    expect(hidden.sizes).toEqual({});
    expect(edit.toggle(sized, 'list').hidden).toEqual(['extra']);
    expect(edit.resize(sized, 'list').sizes).toEqual({});
    expect(sized.sizes).toEqual({ list: 'M' });
    expect(original).toEqual(defaultWidgetLayout(catalog));
    expect(edit.reset()).toEqual(original);
    expect(edit.reset()).not.toBe(original);
  });

  it('rejects forbidden sizes, unknown IDs and hiding locked widgets', () => {
    const edit = placedEdits(catalog);
    const layout = edit.reset();
    expect(edit.resize(layout, 'list', 'S')).toEqual(layout);
    expect(edit.toggle(layout, 'pin')).toEqual(layout);
    expect(edit.toggle(layout, 'old')).toEqual(layout);
    expect(edit.reorder(layout, 'old', 0)).toEqual(layout);
  });
});

describe('WidgetBoundary', () => {
  it('isolates a real render exception, keeps the reference stable and recovers on fresh data', () => {
    const host = document.createElement('div');
    const root = createRoot(host, { onCaughtError: vi.fn() });
    const report = vi.fn();
    function Tile({ broken }: { broken: boolean }) {
      if (broken) throw new Error('internal detail');
      return h('span', null, 'Recovered');
    }
    const draw = (resetKey: number, broken: boolean) => flushSync(() => root.render(h('main', null,
      h(WidgetBoundary, { resetKey, onErrorReference: report }, h(Tile, { broken })),
      h(WidgetBoundary, null, h('output', null, 'Healthy')))));
    try {
      draw(1, true);
      const sibling = host.querySelector('output');
      const alert = host.querySelector('[role="alert"]')!;
      const reference = alert.getAttribute('data-error-reference');
      expect(sibling?.textContent).toBe('Healthy');
      expect(reference).toMatch(/^W-[0-9a-f]{12}$/);
      expect(alert.textContent).toContain(reference);
      expect(report).toHaveBeenCalledWith(reference);
      expect(host.innerHTML).not.toContain('internal detail');
      draw(1, false);
      expect(host.querySelector('[role="alert"]')).toBe(alert);
      expect(report).toHaveBeenCalledTimes(1);
      draw(2, false);
      expect(host.querySelector('[role="alert"]')).toBeNull();
      expect(host.textContent).toContain('Recovered');
      expect(host.querySelector('output')).toBe(sibling);
    } finally { root.unmount(); }
  });

  it('can retry after a development probe throws without changing resetKey', () => {
    const host = document.createElement('div');
    const root = createRoot(host, { onCaughtError: vi.fn() });
    let broken = true;
    const onRetry = vi.fn(() => { broken = false; });
    const crashProbe = () => { if (broken) throw new Error('probe'); };
    try {
      flushSync(() => root.render(h(WidgetBoundary, { crashProbe, onRetry }, 'Ready')));
      flushSync(() => host.querySelector('button')!.click());
      expect(onRetry).toHaveBeenCalledOnce();
      expect(host.textContent).toBe('Ready');
    } finally { root.unmount(); }
  });
});
