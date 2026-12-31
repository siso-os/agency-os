// uihub: arc:calendar (lib/use-today, shared by calendar and date-range-picker)
// Arc's useToday (uiarc.dev, MIT, siso-ui-hub app/src/arc/lib/use-today.ts), changed for the kit: "today" is the day in
// the region's time zone (../../region/region.ts), not the browser's, so a till in one city and a laptop in another mark the
// same day, and the day turns over at the region's midnight. The Date it returns is that calendar day at local midnight, as Arc expects.
import { useMemo, useSyncExternalStore } from "react";
import { msUntilMidnight, zoneFormat } from "../../region/region.ts";

/** Today's date in the region's time zone as YYYY-MM-DD. */
export const vnDateKey = (at: Date = new Date()) => zoneFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
const fromKey = (key: string) => {
  const [year = 1970, month = 1, day = 1] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
};
/** Milliseconds until the next midnight in the region's zone. */
const untilVnMidnight = () => msUntilMidnight();

const subscribeToday = (notify: () => void) => {
  let timer = 0;
  const schedule = () => { timer = window.setTimeout(() => { notify(); schedule(); }, untilVnMidnight() + 1000); };
  const onVisible = () => { if (document.visibilityState === "visible") notify(); };
  schedule();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", notify);
  return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", notify); };
};
const readToday = () => vnDateKey();
const serverToday = () => "";

/** The date in Vietnam. Undefined before mount, so markup never depends on a server clock; follows midnight after. */
export function useToday() {
  const key = useSyncExternalStore(subscribeToday, readToday, serverToday);
  return useMemo(() => (key ? fromKey(key) : undefined), [key]);
}
