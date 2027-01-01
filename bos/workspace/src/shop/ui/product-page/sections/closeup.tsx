// origin: a partner's screen, taken over as code and set on the box.
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { t } from "../../../lib/i18n.ts";
import type { Lang } from "../../../lib/now.ts";
import { cn } from "../../kit/cn.ts";
import { OverPage } from "../../shell/over-page.tsx";
const ROUND = "grid size-11 place-items-center rounded-full bg-card/90 text-ink shadow-card hover:text-brand";
const ARROW = cn(ROUND, "absolute top-1/2 -translate-y-1/2 max-[899px]:hidden");
export function Closeup({ lang }: { lang: Lang }) {
  return (
    <template data-closeup-frame>
      <OverPage className="pc size-full max-h-none overflow-hidden bg-transparent" aria-label={t(lang, "photos")} data-closeup-view>
        <ul className="pc-row m-0 grid size-full list-none snap-x snap-mandatory auto-cols-[100%] grid-flow-col overflow-x-auto overflow-y-hidden overscroll-contain p-0 [scrollbar-width:none]" data-closeup-row />
        <div className="pc-tools">
          <p className="pointer-events-none absolute left-3 top-3 m-0 flex h-11 items-center rounded-full bg-card/90 px-4 text-sm font-semibold tabular-nums text-mute shadow-card empty:hidden" data-closeup-at aria-live="polite" />
          <div className="absolute right-3 top-3 flex gap-2">
            <button type="button" className={cn(ROUND, "group")} aria-pressed="false" aria-label={t(lang, "nearer")} data-closeup-zoom>
              <ZoomIn aria-hidden="true" className="size-5 group-aria-pressed:hidden" /><ZoomOut aria-hidden="true" className="hidden size-5 group-aria-pressed:block" />
            </button>
            <button type="button" className={ROUND} aria-label={t(lang, "close")} data-closeup-close><X aria-hidden="true" className="size-5" /></button>
          </div>
          <button type="button" className={cn(ARROW, "left-4")} aria-label={t(lang, "prevPhoto")} data-closeup-prev><ChevronLeft aria-hidden="true" className="size-5" /></button>
          <button type="button" className={cn(ARROW, "right-4")} aria-label={t(lang, "nextPhoto")} data-closeup-next><ChevronRight aria-hidden="true" className="size-5" /></button>
        </div>
      </OverPage>
    </template>
  );
}
