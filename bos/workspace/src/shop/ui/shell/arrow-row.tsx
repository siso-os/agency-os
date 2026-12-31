// origin: a partner's screen, taken over as code and set on the box.
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "../../lib/i18n.ts";
import type { Lang } from "../../lib/now.ts";
import { cn } from "../kit/cn.ts";
const ARROW = "absolute top-1/2 z-[2] hidden size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-0 bg-card text-ink shadow-card hover:text-brand before:absolute before:-inset-1 before:rounded-full before:content-[''] lg:grid [&_svg]:size-5";
export function ArrowRow({ lang, children, className }: { lang: Lang; children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative min-w-0", className)} data-arrow-row>
      {children}
      <button type="button" tabIndex={-1} aria-label={t(lang, "rowBack")} className={cn(ARROW, "left-0")} hidden data-row-prev><ChevronLeft aria-hidden="true" /></button>
      <button type="button" tabIndex={-1} aria-label={t(lang, "rowNext")} className={cn(ARROW, "right-0")} hidden data-row-next><ChevronRight aria-hidden="true" /></button>
    </div>
  );
}
