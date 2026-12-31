// origin: a partner's screen, taken over as code and set on the box.
import { ChevronDown, X } from "lucide-react";
import { cn } from "../kit/cn.ts";
import { pillClass, PillTick } from "../kit/pill.tsx";
import { t } from "../../lib/i18n.ts";
import { chosenCount, type ListView, type Pick_ } from "./list-data.ts";
const SHEET = cn(
  "flex flex-col bg-card text-ink",
  "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:max-h-[calc(100dvh-var(--hd-h))] max-md:rounded-t-card max-md:pb-[env(safe-area-inset-bottom)] max-md:shadow-pop",
  "max-md:transition-[transform] max-md:duration-200 max-md:ease-out max-md:starting:[transform:translateY(100%)]",
  "md:transition-[transform,opacity] md:duration-200 md:ease-out md:starting:opacity-0 md:starting:[transform:translateY(-6px)]",
  "max-md:before:mx-auto max-md:before:mt-2 max-md:before:block max-md:before:h-1 max-md:before:w-10 max-md:before:shrink-0 max-md:before:rounded-full max-md:before:bg-line-strong max-md:before:content-['']",
  "md:absolute md:left-0 md:top-full md:z-20 md:mt-2 md:max-h-[min(calc(100dvh-var(--hd-h)-6rem),640px)] md:w-[min(46rem,calc(100vw-2*var(--pad)))] md:rounded-card md:shadow-pop",
);
const GROUP = "m-0 min-w-0 border-0 p-0";
const LEGEND = "mb-1 p-0 text-sm font-semibold text-ink";
const TWO = "-mx-[4px] grid grid-cols-2";
const SHOWN = 7;
function Choice({ one: { name, value, label, n, on }, at }: { one: Pick_; at: number }) {
  return (
    <label className={cn(pillClass({ surface: "panel" }), "min-w-0")}>
      <input type={name === "price" ? "radio" : "checkbox"} name={name} value={value} defaultChecked={on} className="sr-only" />
      <PillTick /><span className="min-w-0 truncate">{label}</span>
      <span className="ml-auto pl-2 text-xs font-normal text-mute" data-part={`n-${name}-${at}`}>{n}</span>
    </label>
  );
}
export function FilterSheet({ view }: { view: ListView }) {
  const { lang, brands } = view, chosen = chosenCount(view);
  const many = brands.length > SHOWN + 1;
  const status = [view.stock, view.sale].filter((one): one is Pick_ => !!one);
  return (
    <details className="filters group/f relative shrink-0" data-close-outside>
      <summary className={cn(pillClass({ surface: "panel" }), "-ml-[4px] gap-2 font-semibold group-open/f:bg-brand group-open/f:text-on-brand")}>
        {t(lang, "filter")}
        <span data-part="active-n" className="grid size-5 place-items-center rounded-full bg-brand text-xs font-semibold text-on-brand empty:hidden group-open/f:bg-card group-open/f:text-brand">{chosen || ""}</span>
        <ChevronDown aria-hidden="true" className="size-4 transition-[transform] duration-200 group-open/f:[transform:rotate(180deg)]" />
      </summary>
      <div className={SHEET} role="group" aria-labelledby="filter-sheet-title" data-sheet>
        <div className="flex shrink-0 items-center justify-between pl-4 pr-2 md:pl-5 md:pr-3 md:pt-2">
          <p id="filter-sheet-title" className="m-0 text-base font-semibold">{t(lang, "filter")}</p>
          <button type="submit" aria-label={t(lang, "close")} className="grid size-11 cursor-pointer place-items-center rounded-full text-ink hover:bg-well"><X aria-hidden="true" className="size-5" /></button>
        </div>
        <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-4 pb-4 md:grid-cols-2 md:gap-x-6 md:px-5" data-soon>
          {brands.length > 0 && (
            <fieldset className={cn(GROUP, "group/brands md:row-span-2")}><legend className={LEGEND}>{t(lang, "brandFacet")}</legend>
              <div className={TWO}>
                {(many ? brands.slice(0, SHOWN) : brands).map((one, i) => <Choice key={one.value} one={one} at={i} />)}
                {many && (
                  <div className="hidden has-[:checked]:contents group-has-[[data-more-brands]:checked]/brands:contents">
                    {brands.slice(SHOWN).map((one, i) => <Choice key={one.value} one={one} at={SHOWN + i} />)}
                  </div>
                )}
                {many && (
                  <label className="order-last flex h-11 cursor-pointer items-center gap-1 px-3 text-sm font-semibold text-brand has-focus-visible:outline-2 has-focus-visible:outline-brand">
                    <input type="checkbox" className="sr-only" data-more-brands />
                    <span className="group-has-[[data-more-brands]:checked]/brands:hidden">{t(lang, "moreBrands", { n: brands.length - SHOWN })}</span>
                    <span className="hidden group-has-[[data-more-brands]:checked]/brands:inline">{t(lang, "fewerBrands")}</span>
                    <ChevronDown aria-hidden="true" className="size-4 group-has-[[data-more-brands]:checked]/brands:rotate-180" />
                  </label>
                )}
              </div>
            </fieldset>
          )}
          {view.groups.length > 0 && (
            <fieldset className={cn(GROUP, "md:row-span-2")}><legend className={LEGEND}>{t(lang, "groupFacet")}</legend>
              <div className={TWO}>
                {view.groups.map((one, i) => <Choice key={one.value} one={one} at={i} />)}
              </div>
            </fieldset>
          )}
          {view.bands.length > 0 && (
            <fieldset className={GROUP}><legend className={LEGEND}>{t(lang, "priceFacet")}</legend>
              <div className={TWO}>
                <label className={cn(pillClass({ surface: "panel" }), "min-w-0")}><input type="radio" name="price" value="" defaultChecked={!view.ask.price} className="sr-only" /><PillTick /><span className="min-w-0 truncate">{t(lang, "anyPrice")}</span></label>
                {view.bands.map((one, i) => <Choice key={one.value} one={one} at={i} />)}
              </div>
            </fieldset>
          )}
          {status.length > 0 && (
            <fieldset className={GROUP}><legend className={LEGEND}>{t(lang, "status")}</legend>
              <div className={TWO}>
                {status.map((one, i) => <Choice key={one.name} one={one} at={i} />)}
              </div>
            </fieldset>
          )}
        </div>
        <div className="grid shrink-0 grid-cols-[1fr_2fr] gap-3 border-t border-line px-4 py-3 md:flex md:justify-end md:px-5" data-sheet-foot>
          <a href={view.clear} data-ask className="inline-flex min-h-12 items-center justify-center rounded-control bg-tint px-5 text-center text-sm font-semibold text-brand no-underline hover:brightness-95">{t(lang, "clearFilters")}</a>
          <button type="submit" data-show className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-control bg-brand px-6 text-sm font-semibold text-on-brand hover:brightness-95"><span data-part="show">{view.count ? t(lang, "showN", { n: view.count }) : t(lang, "showNone")}</span></button>
        </div>
      </div>
    </details>
  );
}
