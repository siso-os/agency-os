// uihub: arc:command-palette
// What the palette does beside drawing: where the keys are, how high the frame stands, where the answers lie, and what ends by itself.
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";

type At<T extends HTMLElement = HTMLElement> = RefObject<T | null>;

/** Runs `then` once `on` has stood for `ms`. Another `on` starts the wait again, and leaving drops it. */
export function useAfter(on: unknown, ms: number, then: () => void) {
  const run = useRef(then);
  run.current = then;
  useEffect(() => { if (!on) return; const id = setTimeout(() => run.current(), ms); return () => clearTimeout(id); }, [on, ms]);
}
/** Keeps what was drawn last, for the next time it is drawn. */
export function useKept<T>(ref: RefObject<T>, value: T) {
  useEffect(() => { ref.current = value; });
}
/** The edge answers each letter: it lifts at once and settles by itself. Still for who asked for less motion. */
export function useLift(edge: At, query: string) {
  useEffect(() => {
    if (!query || !edge.current?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lift = edge.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.2, 0, 0, 1)' });
    return () => lift.cancel();
  }, [edge, query]);
}
/** The keys go to the field: from the start where that is asked for, and on ⌘K. In the same step the field is drawn, for it may take the place of one that
 *  stood in for it and had the cursor: a dialog that sees its cursor gone puts it on itself a frame later, and the next letters go nowhere. */
export function useField(field: At<HTMLInputElement>, autoFocus: boolean) {
  useLayoutEffect(() => { if (autoFocus) field.current?.focus({ preventScroll: true }); }, [field, autoFocus]);
  useEffect(() => {
    const focusShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key?.toLowerCase() === "k") { event.preventDefault(); field.current?.focus(); }
    };
    document.addEventListener("keydown", focusShortcut);
    return () => document.removeEventListener("keydown", focusShortcut);
  }, [field]);
}
/** The frame is as high as its list, and the answers lie on the lit row. Gives back how to place them again. */
export function usePlaced({ list: listRef, frame: frameRef, scroller: scrollRef, answers: answersRef }: { list: At; frame: At; scroller: At; answers: At }): () => void {
  const place = useCallback(() => {
    const list = listRef.current, frame = frameRef.current, scroller = scrollRef.current, answers = answersRef.current;
    if (!list || !frame || !scroller) return;
    // The frame is as high as its list, up to what the glass has room for. The CSS moves it there.
    // A row that folds away is not counted: the frame goes straight to where it ends, and does not swell first.
    const gone = list.querySelector<HTMLElement>('[data-gone]')?.offsetHeight ?? 0;
    frame.style.setProperty('--list', `${Math.ceil(list.offsetHeight - gone)}px`);
    scroller.toggleAttribute('data-more', scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 4);
    for (const button of list.querySelectorAll<HTMLElement>('[data-for-option]')) {
      const option = document.getElementById(button.dataset.forOption!)
      if (!option) continue
      button.style.transform = `translateY(${option.offsetTop}px)`
      button.style.height = `${option.offsetHeight}px`
    }
    const row = list.querySelector<HTMLElement>('[data-lit]');
    if (!answers || !row) return;
    let top = 0;
    for (let one: HTMLElement | null = row; one && one !== list; one = one.offsetParent as HTMLElement | null) top += one.offsetTop;
    answers.style.transform = `translateY(${top}px)`;
    // The words of the row end where its answers begin.
    frame.style.setProperty('--answers', `${answers.offsetWidth}px`);
    answers.style.height = `${row.offsetHeight}px`;
  }, [listRef, frameRef, scrollRef, answersRef]);
  useLayoutEffect(place);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(place);
    watch.observe(list);
    if (scrollRef.current) watch.observe(scrollRef.current);
    return () => watch.disconnect();
  }, [place, listRef, scrollRef]);
  return place;
}
/** The lit row comes into sight: its list moves and not the page. The first of a group brings its heading, and none hides under the row that is always there (`last`). */
export function useInSight(scrollRef: At, id: string | undefined, last: string) {
  useEffect(() => {
    const scroller = scrollRef.current, row = id ? document.getElementById(id) : null;
    if (!scroller || !row || row.closest(last)) return;
    const frame = scroller.getBoundingClientRect(), box = row.getBoundingClientRect(), over = frame.top + 36, under = frame.bottom - 8 - (scroller.querySelector<HTMLElement>(last)?.offsetHeight ?? 0);
    if (box.top < over) scroller.scrollTop -= over - box.top; else if (box.bottom > under) scroller.scrollTop += box.bottom - under;
  }, [scrollRef, id, last]);
}
/** Other words: the list starts at its top again. */
export function useTop(scrollRef: At, query: string) {
  useLayoutEffect(() => { scrollRef.current?.scrollTo?.({ top: 0 }); }, [scrollRef, query]);
}
