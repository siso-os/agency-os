import { useEffect, useRef } from "react";

/** Runs `then` every `ms`, until the part leaves the page. */
export function useEvery(ms: number, then: () => void) {
  const now = useRef(then);
  now.current = then;
  useEffect(() => { const tick = setInterval(() => now.current(), ms); return () => clearInterval(tick); }, [ms]);
}
