// origin: a partner's screen, taken over as code and set on the box.
import type { State } from "../../goods.ts";
import type { Lang } from "../../lib/now.ts";
import { stateText } from "../../lib/i18n.ts";
import { cn } from "../kit/cn.ts";
const COLOUR: Record<State, string> = { in: "text-ok", order: "text-wait", out: "text-mute" };
export function StockState({ lang, state, large = false, label, className }: { lang: Lang; state: State; large?: boolean; label?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-semibold", large ? "text-sm" : "text-xs", COLOUR[state], className)} data-state={state}>
      <span aria-hidden="true" className={cn("size-[7px] rounded-full", state === "out" ? "ring-1 ring-current" : "bg-current")} />
      {label ?? stateText(lang, state)}
    </span>
  );
}
