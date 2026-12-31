// uihub: siso:widgets
import { fitWidgetSpan } from './layout.js';

const columns = 12;
const clamp = (n: number) => Number.isFinite(n) ? Math.min(columns, Math.max(1, Math.ceil(n))) : columns;

type Card = { id: string; preferred: number; minimum: number; tall: boolean };
type Drawn = Card & { span: number };

/** Keep the preferred grouping as long as the minimums can share this run of columns. */
function fill(cards: Card[], start: number, room: number): Drawn[] {
  const run: Drawn[] = [];
  let preferred = 0, minimum = 0, remaining = room;
  for (let i = start; i < cards.length; i++) {
    const card = cards[i]!;
    if (minimum + card.minimum > room || (run.length && preferred + card.preferred > room)) break;
    const span = Math.max(card.minimum, card.preferred);
    run.push({ ...card, span });
    preferred += card.preferred;
    minimum += card.minimum;
    remaining -= span;
  }

  // Borrow one column at a time so the largest remaining surplus pays first.
  while (remaining < 0) {
    const donor = run.reduce((a, b) => b.span - b.minimum > a.span - a.minimum ? b : a);
    donor.span--;
    remaining++;
  }
  if (run.length) run[run.length - 1]!.span += remaining;
  return run;
}

/**
 * Pack one band in reading order. Preferences are columns. Minimums are columns
 * too, or pixel minWidths when the container measurement is supplied.
 * Use spans[id] and rows[id] ?? 1 as CSS grid spans.
 */
export function packLayout<Id extends string>(
  order: readonly Id[],
  preferredOf: (id: Id) => number,
  minimumOf: (id: Id) => number,
  rowsOf: (id: Id) => number = () => 1,
  measured?: { width: number; gap?: number },
): { spans: Record<string, number>; rows: Record<string, number> } {
  const cards = order.map(id => ({
    id,
    preferred: clamp(preferredOf(id)),
    minimum: measured ? fitWidgetSpan(1, minimumOf(id), measured.width, measured.gap) : clamp(minimumOf(id)),
    tall: rowsOf(id) > 1,
  }));
  const spans: Record<string, number> = Object.create(null);
  const rows: Record<string, number> = Object.create(null);
  let next = 0;
  while (next < cards.length) {
    const first = fill(cards, next, columns);
    for (const card of first) spans[card.id] = card.span;
    next += first.length;
    if (next === cards.length || !first.some(card => card.tall)) continue;

    // A tall tile in the middle leaves two separate gaps. Only extend the
    // tiles if the next widgets can fill each gap without crossing a tile.
    const gaps: number[] = [];
    let gap = 0;
    for (const card of first) {
      if (!card.tall) gap += card.span;
      else if (gap) { gaps.push(gap); gap = 0; }
    }
    if (gap) gaps.push(gap);
    const second: Drawn[] = [];
    for (const room of gaps) {
      const run = fill(cards, next + second.length, room);
      if (!run.length) { second.length = 0; break; }
      second.push(...run);
    }
    if (second.length) {
      for (const card of first) if (card.tall) rows[card.id] = 2;
      for (const card of second) spans[card.id] = card.span;
      next += second.length;
    }
  }
  return { spans, rows };
}
