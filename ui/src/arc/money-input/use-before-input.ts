import { useEffect, useRef, type RefObject } from "react";

/** Hears each edit of a box before the browser writes it (beforeinput), with the newest `held`. React's own onBeforeInput knows only typed text. */
export function useBeforeInput(box: RefObject<HTMLInputElement | null>, held: (event: InputEvent) => void): void {
  const newest = useRef(held);
  newest.current = held;
  useEffect(() => {
    const input = box.current;
    if (!input) return;
    const hold = (event: Event) => newest.current(event as InputEvent);
    input.addEventListener("beforeinput", hold);
    return () => input.removeEventListener("beforeinput", hold);
  }, [box]);
}
