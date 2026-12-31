// origin: a partner's screen, taken over as code and set on the box.
import { ChevronRight } from "lucide-react";
import { makeKey, makeSize } from "../../../base/make.tsx";
import { offOf, type Product } from "../../goods.ts";
import { t } from "../../lib/i18n.ts";
import { foreign, shop } from "../../lib/now.ts";
import { toCard, type ShellData } from "../../lib/shell.ts";
import { cn } from "../kit/cn.ts";
import { Photo } from "../product/photo.tsx";
import { ChooseByPanel } from "./choose-by-panel.tsx";
import type { ChooseBy, ListView } from "./list-data.ts";
const PHONE_COLS: Record<number, string> = { 1: "grid-cols-3", 2: "grid-cols-3", 3: "grid-cols-3", 4: "grid-cols-2", 5: "grid-cols-3", 6: "grid-cols-3", 7: "grid-cols-4", 8: "grid-cols-4" };
const TABLET_COLS: Record<number, string> = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4", 5: "md:grid-cols-5", 6: "md:grid-cols-6", 7: "md:grid-cols-7", 8: "md:grid-cols-8" };
const LAPTOP_COLS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-1", 3: "lg:grid-cols-2", 4: "lg:grid-cols-2", 5: "lg:grid-cols-3", 6: "lg:grid-cols-3", 7: "lg:grid-cols-4", 8: "lg:grid-cols-4" };
const TILE = "grid h-11 min-w-0 place-items-center rounded-card bg-card px-1 text-center text-sm font-semibold leading-tight text-ink no-underline shadow-card hover:shadow-pop md:h-14 lg:h-auto lg:text-base aria-[current=true]:bg-tint aria-[current=true]:text-brand aria-[current=true]:shadow-[inset_0_0_0_1.5px_var(--color-brand)]";
/** `all`: every thing of this category, before anybody narrowed it down. */
export function CategoryHead({ view, all, title, own, choose, shell }: { view: ListView; all: Product[]; title: string; /** The name is written by the house, in its own language. */ own: boolean; choose: ChooseBy | null; shell: ShellData }) {
  const lang = view.lang, sale = all.filter((one) => one.state !== "out" && offOf(one.price, one.was) > 0), pick = [...sale, ...all].find((one) => one.photos.length), tiles = view.brands.slice(0, 8);
  const words = sale.length < all.length ? t(lang, "onSaleN", { n: sale.length }) : t(lang, "upTo", { n: Math.max(0, ...sale.map((one) => offOf(one.price, one.was))) }), name = own ? foreign(lang) : undefined;
  return (
    <section className="wrap pb-1" data-section="category-head">
      <div>
        <h1 className="m-0 inline font-display text-xl leading-tight text-ink lg:text-3xl" lang={name}>{title}</h1>{" "}
        <span className="ml-1 whitespace-nowrap text-sm text-mute lg:text-base" aria-live="polite" data-part="title-count">{t(lang, "items", { n: view.count })}</span>
      </div>
      {all.length > 1 && <div className={cn("mt-3 grid gap-2 lg:gap-3", tiles.length > 0 && "lg:grid-cols-2")}>
        <div className="relative isolate flex h-[108px] items-center overflow-hidden rounded-card bg-brand-deep text-cream shadow-card lg:h-[168px]" data-banner>
          <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 640 170" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
            <circle cx="560" cy="85" r="136" fill="var(--sys-surface)" fillOpacity="0.06" />
            <path d="M260 170C360 105 470 120 560 45S620 20 640 24V170H260Z" fill="var(--sys-action)" fillOpacity="0.28" />
          </svg>
          <div className="relative min-w-0 flex-1 pl-4 lg:pl-7">
            {shell.tagline && <p className="m-0 truncate text-xs lg:text-sm">{shell.tagline}</p>}
            <p aria-hidden="true" className="m-0 truncate text-xl font-semibold leading-tight lg:line-clamp-2 lg:whitespace-normal lg:text-balance lg:text-3xl" lang={name}>{title}</p>
            {sale.length > 0 && (
              <a href={`${view.here}?sale=1`} data-ask
                className="-ml-[4px] mt-0.5 inline-flex min-h-11 max-w-full items-center gap-1 text-balance rounded-full border-4 border-transparent bg-card bg-clip-padding pl-3 pr-2 text-xs font-semibold text-brand no-underline hover:brightness-95 lg:text-sm">
                {words}<ChevronRight aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
              </a>
            )}
          </div>
          {pick && (
            <span className="relative mr-2.5 grid size-[84px] shrink-0 place-items-center overflow-hidden rounded-card bg-card p-1.5 shadow-pop lg:mr-4 lg:size-[132px] lg:p-2">
              <Photo photo={toCard(lang, pick).photo} sizes="200px" alt="" eager />
            </span>
          )}
        </div>
        {tiles.length > 0 && (
          <div data-part="tiles">
            <ul aria-label={t(lang, "brands")} className={cn("m-0 grid h-full list-none gap-2 p-0 lg:gap-3", tiles.length > 1 && "lg:grid-rows-2", PHONE_COLS[tiles.length], TABLET_COLS[tiles.length], LAPTOP_COLS[tiles.length])}>
              {tiles.map((one) => {
                const mark = shop().house.makes?.[makeKey(one.value)], size = mark ? makeSize(mark.wide) : null;
                return (
                  <li key={one.value} className="grid min-w-0">
                    <a href={one.href} data-ask data-again={`tile ${one.value}`} data-brand-tile={mark ? "" : undefined} aria-current={one.on ? "true" : undefined} className={TILE}>
                      {mark && size ? <img src={mark.url} width={Math.round(size.width * 1.9)} height={Math.round(size.height * 1.9)} alt={one.label} title={one.label} loading="lazy" decoding="async" draggable={false} className="max-h-[60%] max-w-[82%] object-contain mix-blend-multiply" /> : one.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>}
      {choose && <ChooseByPanel lang={lang} choose={choose} />}
    </section>
  );
}
