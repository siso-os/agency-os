// origin: a partner's screen, taken over as code and set on the box.
import { ArrowRight, ShoppingCart } from "lucide-react";
import type { ReactNode } from "react";
import { deliveryLine } from "../../lib/delivery.ts";
import { t } from "../../lib/i18n.ts";
import type { ShellData } from "../../lib/shell.ts";
import { OwnIcon } from "../kit/own-icon.tsx";
import { CategoryTiles, launcherTiles } from "./category-tiles.tsx";
import { BTN, SOLID } from "./look.ts";
export function EmptyBasket({ shell, className = "", children }: { shell: ShellData; className?: string; children?: ReactNode }) {
  const lang = shell.lang, way = deliveryLine(lang, 0), tiles = launcherTiles(lang);
  return (
    <div className={`grid gap-3 ${className}`} data-empty>
      <div className="grid justify-items-center gap-3 rounded-card bg-card px-4 py-5 text-center shadow-card lg:py-8">
        <span aria-hidden="true" className="grid size-[120px] place-items-center rounded-full bg-tint text-brand lg:size-[144px]" data-empty-art><ShoppingCart strokeWidth={1.5} className="size-[56px] lg:size-[64px]" /></span>
        <h1 className="m-0 text-pretty font-display text-xl leading-tight lg:text-3xl" data-focus tabIndex={-1}>{t(lang, "emptyTitle")}</h1>
        <p className="m-0 flex flex-wrap items-center justify-center gap-x-2 text-pretty text-sm text-mute lg:text-base">
          {t(lang, "emptyLine")}
          {way && <span className="inline-flex items-center gap-1.5"><OwnIcon mark="truck" bare className="size-6" />{[way.line, way.note].filter(Boolean).join(" · ")}</span>}
        </p>
        <a href={shell.deals ? `${shell.allHref}?sale=1` : shell.allHref} className={`max-w-xs ${SOLID} ${BTN}`}>{t(lang, shell.deals ? "seeDeals" : "allProducts")}<ArrowRight aria-hidden="true" className="size-4" /></a>
      </div>
      {children}
      {tiles.length > 1 && <CategoryTiles lang={lang} label={t(lang, "byGroup")} tiles={tiles} className="min-w-0" section="tiles" />}
    </div>
  );
}
