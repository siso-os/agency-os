'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

interface Place {
  top: number;
  left: number;
  width: number;
  height: number;
}
const placeOf = (el: HTMLElement): Place => ({ top: el.offsetTop, left: el.offsetLeft, width: el.offsetWidth, height: el.offsetHeight });

/** A duration token in ms. Zero when the person asks for reduced motion, and in tests without a stylesheet. */
function duration(el: Element, token: string): number {
  const value = getComputedStyle(el).getPropertyValue(token).trim();
  return (parseFloat(value) || 0) * (/[\d.]s$/.test(value) ? 1000 : 1);
}

/**
 * Animates a list whose items change: kept items slide to their new place, new ones rise in, and removed
 * ones slide out while the rest close up. `order` is a string that changes whenever the items or their
 * order do. The first render never animates.
 */
export function useListMotion(ref: RefObject<HTMLElement | null>, order: string) {
  const places = useRef<Map<HTMLElement, Place> | null>(null);

  useLayoutEffect(() => {
    const list = ref.current;
    const before = places.current;
    const items = ([...(list?.children ?? [])] as HTMLElement[]).filter((el) => !el.hasAttribute('data-leaving'));
    places.current = new Map(items.map((el) => [el, placeOf(el)]));
    if (!list || !before || typeof list.animate !== 'function') return;
    const ms = duration(list, '--cr-motion-duration-slow');
    if (!ms) return;
    const timing = { duration: ms, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' };

    for (const [el, now] of places.current) {
      const old = before.get(el);
      if (!old) el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], timing);
      else if (old.top !== now.top || old.left !== now.left) el.animate([{ transform: `translate(${old.left - now.left}px, ${old.top - now.top}px)` }, { transform: 'none' }], timing);
    }
    // React has already removed these, so a copy plays the exit. It is out of the layout, the tab order and
    // the accessibility tree.
    for (const [el, old] of before) {
      if (places.current.has(el) || el.isConnected) continue;
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      copy.removeAttribute('id');
      copy.dataset.leaving = '';
      copy.inert = true;
      copy.setAttribute('aria-hidden', 'true');
      Object.assign(copy.style, { position: 'absolute', top: `${old.top}px`, left: `${old.left}px`, width: `${old.width}px`, height: `${old.height}px`, boxSizing: 'border-box', margin: '0' });
      list.append(copy);
      const exit = copy.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(32px)' }], timing);
      exit.onfinish = exit.oncancel = () => copy.remove();
    }
  }, [ref, order]);
}
