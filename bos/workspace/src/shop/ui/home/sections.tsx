// origin: a partner's screen, taken over as code and set on the box. The parts of the first page.
import { ChevronRight } from "lucide-react";
import { t } from "../../lib/i18n.ts";
import { foreign, type Lang } from "../../lib/now.ts";
import type { CardProduct, ShellData } from "../../lib/shell.ts";
import { GRID_GAP, RAIL_SNAP } from "../cards/card-look.ts";
import { ProductCard } from "../cards/product-card.tsx";
import { cn } from "../kit/cn.ts";
import { OwnIcon } from "../kit/own-icon.tsx";
import { PairedTabs } from "../kit/paired-tabs.tsx";
import { Pill } from "../kit/pill.tsx";
import { PillRow } from "../kit/pill-row.tsx";
import { SeeAll } from "../kit/see-all.tsx";
import { Photo } from "../product/photo.tsx";
import { ArrowRow } from "../shell/arrow-row.tsx";
import { BrandTile } from "../shell/brand-tile.tsx";
import { srcOf } from "../../lib/images.ts";
import type { brandTiles, dealsView, heroOf, PairTab } from "./home-data.ts";
const PANEL = "rounded-block bg-card p-3 lg:p-6", GO = "inline-flex min-h-9 items-center gap-1 rounded-full bg-card px-4 text-[length:var(--text-sm-px)] font-semibold text-brand";
const ROW = `relative -mx-4 flex list-none gap-2 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] ${RAIL_SNAP} max-lg:mask-r-from-[calc(100%-2rem)] max-lg:after:block max-lg:after:w-8 max-lg:after:shrink-0 max-lg:after:content-[''] lg:mx-0 lg:px-0`;
type Deals_ = NonNullable<ReturnType<typeof dealsView>>;

/** On top when no room is shown: the shop's own words, and its picture. */
export function Hero({ lang, hero }: { lang: Lang; hero: ReturnType<typeof heroOf> }) {
  const hasArt = !!(hero.cover || hero.thing);
  if (!hasArt) {
    return (
      <div className="sh-hero-plain">
        <svg className="sh-hero-ground" viewBox="0 0 800 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="690" cy="44" r="78" fill="var(--sys-action)" fillOpacity="0.08" />
          <path d="M0 132C160 88 300 156 490 112S700 84 800 106V180H0Z" fill="var(--sys-action)" fillOpacity="0.07" />
          <path d="M0 152C200 120 390 168 600 136S750 126 800 138V180H0Z" fill="var(--sys-action)" fillOpacity="0.09" />
          <path d="M0 116C180 72 340 142 520 96S710 68 800 92" fill="none" stroke="var(--sys-action)" strokeOpacity="0.16" strokeWidth="1.5" />
        </svg>
        <div className="sh-hero-plain-text">
          <h1>{hero.title}</h1>
          {hero.line && <p>{hero.line}</p>}
        </div>
        <a href={hero.all} className="sh-hero-cta inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-brand px-5 text-[length:var(--text-sm-px)] font-semibold text-on-brand no-underline transition-colors duration-150 hover:bg-brand-deep">{t(lang, "allProducts")}<ChevronRight aria-hidden="true" className="size-4 shrink-0" /></a>
      </div>
    );
  }
  return (
    <div className="relative grid min-h-[220px] grid-cols-[minmax(0,1fr)_42%] items-center overflow-hidden rounded-block bg-tint text-ink lg:h-full lg:min-h-[340px]">
      <div className="flex flex-col items-start gap-2 p-5 lg:p-8">
        <h1 className="m-0 font-display text-xl leading-tight lg:text-3xl">{hero.title}</h1>
        {hero.line && <p className="m-0 max-w-[46ch] text-sm text-mute lg:text-base">{hero.line}</p>}
        <a href={hero.all} className="mt-2 inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-brand px-5 text-[length:var(--text-sm-px)] font-semibold text-on-brand no-underline transition-colors duration-150 hover:bg-brand-deep">{t(lang, "allProducts")}<ChevronRight aria-hidden="true" className="size-4 shrink-0" /></a>
      </div>
      {hero.cover ? <span className="block size-full"><Photo photo={hero.cover} fit="cover" alt="" eager sizes="(min-width: 1024px) 420px, 42vw" /></span>
        : hero.thing && <a href={hero.thing.href} className="sh-hero-thing grid h-full max-h-[340px] place-items-center p-4"><Photo photo={hero.thing.photo} alt={hero.thing.name} eager sizes="(min-width: 1024px) 380px, 40vw" /></a>}
    </div>
  );
}
export function Featured({ lang, products, allHref, wide }: { lang: Lang; products: CardProduct[]; allHref: string; wide?: boolean }) {
  if (!products.length) return null;
  return (
    <section aria-labelledby="featured-title" className="sh-featured" data-section="featured">
      <div className="sh-featured-head">
        <h2 id="featured-title">{t(lang, "allProducts")}</h2>
        <SeeAll href={allHref}>{t(lang, "viewAll")}</SeeAll>
      </div>
      <ul className="sh-featured-grid" data-wide={wide || undefined}>
        {products.map((one) => (
          <li key={one.id}>
            <ProductCard lang={lang} product={one} variant="framed" />
          </li>
        ))}
      </ul>
    </section>
  );
}
export function Seen({ lang, cards }: { lang: Lang; cards: CardProduct[] }) {
  if (!cards.length) return null;
  return (
    <section aria-labelledby="seen-title" className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="seen">
      <h2 id="seen-title" className="m-0 text-base font-semibold text-ink lg:text-xl">{t(lang, "goOn")}</h2>
      <ul data-rail className={`relative -mx-[var(--pad)] mb-0 mt-3 flex list-none overflow-x-auto scroll-px-[var(--pad)] px-[var(--pad)] pb-1 [scrollbar-width:none] max-lg:mask-r-from-[calc(100%-2rem)] lg:mx-0 lg:scroll-px-0 lg:px-0 ${GRID_GAP} ${RAIL_SNAP}`}>
        {cards.map((one) => <li key={one.id} className="w-[46%] min-w-[11rem] shrink-0 md:w-[13rem] xl:w-[calc((100%-5*var(--grid-gap-lg))/6)]"><ProductCard lang={lang} product={one} variant="framed" /></li>)}
      </ul>
    </section>
  );
}
export function DealBanner({ lang, deals }: { lang: Lang; deals: Deals_ }) {
  return (
    <section aria-label={t(lang, "onSaleN", { n: deals.count })} className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="banner">
      <a href={deals.all} className="relative block overflow-hidden rounded-block bg-brand-deep text-on-brand no-underline">
        <span className="relative flex items-center gap-3 pr-4 lg:gap-6 lg:pr-8">
          <span className="flex min-h-[104px] min-w-0 flex-1 flex-col items-start justify-center gap-1 py-4 pl-4 lg:min-h-[128px] lg:pl-8">
            <span className="text-[length:var(--text-sm-px)] font-semibold lg:text-[length:var(--text-base-px)]">{t(lang, "onSaleN", { n: deals.count })}</span>
            <span className="text-xl font-bold leading-tight lg:text-3xl">{t(lang, "upTo", { n: deals.most })}</span>
            <span className={cn(GO, "mt-1")}>{t(lang, "seeNow")}<ChevronRight aria-hidden="true" className="size-4" /></span>
          </span>
          <span className="flex shrink-0 gap-1.5 max-md:[&>*:nth-child(n+3)]:hidden md:gap-3">
            {deals.photos.map((one) => <span key={one} className="size-14 overflow-hidden rounded-control bg-card p-1.5 md:size-24 md:p-2"><Photo photo={one} sizes="96px" alt="" /></span>)}
          </span>
        </span>
      </a>
    </section>
  );
}
export function Deals({ lang, deals }: { lang: Lang; deals: Deals_ }) {
  const { tabs } = deals, vi = foreign(lang);
  return (
    <section id="deals" aria-label={t(lang, "todayDeals")} className="wrap mt-4 scroll-mt-[calc(var(--hd-h)+12px)] lg:mt-6" data-section="deals">
      <div className="overflow-hidden rounded-block border border-tint-line bg-tint" data-tabs>
        {tabs.map((one, i) => <input key={one.key} type="radio" name="deals" id={`deals-${one.key}`} defaultChecked={i === 0} className="sr-only" aria-label={one.label} />)}
        <ul className="m-0 flex list-none overflow-x-auto p-0 [scrollbar-width:none] max-lg:mask-r-from-[calc(100%-2rem)] max-lg:after:block max-lg:after:w-8 max-lg:after:shrink-0 max-lg:after:content-['']" data-tab-list>
          {tabs.map((one, i) => (
            <li key={one.key} className="shrink-0 lg:min-w-0 lg:flex-1">
              <label htmlFor={`deals-${one.key}`} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 whitespace-nowrap px-3 text-sm font-semibold text-mute lg:px-4 lg:text-base">
                {i === 0 && <OwnIcon mark="gift" bare className="size-6" />}{one.label}
              </label>
            </li>
          ))}
        </ul>
        <div data-tab-panels>
          {tabs.map((one) => (
            <div key={one.key} className="hidden p-3 lg:p-4" data-deal-tab>
              {one.pills.length > 0 && (
                <ArrowRow lang={lang} className="mb-2">
                  <PillRow label={one.label}>
                    <Pill href={one.href} data-g="" aria-current="true" surface="ground">{t(lang, "all")}</Pill>
                    {one.pills.map((pill) => <Pill key={pill.g} href={pill.href} data-g={pill.g} surface="ground" lang={vi}>{pill.label}</Pill>)}
                  </PillRow>
                </ArrowRow>
              )}
              <ul className={`${ROW} ${GRID_GAP} m-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:p-0 lg:[&>li:nth-child(n+6_of_:not([hidden]))]:hidden`} data-deal-cards data-rail>
                {one.items.map((card) => <li key={card.id} data-g={card.g} className="w-[46%] min-w-[11rem] shrink-0 lg:w-auto lg:min-w-0"><ProductCard lang={lang} product={card} variant="framed" /></li>)}
              </ul>
            </div>
          ))}
        </div>
        <p className="m-0 flex justify-center px-3 pb-4"><SeeAll href={deals.all} loud>{t(lang, "allDeals")}</SeeAll></p>
      </div>
    </section>
  );
}
function Banner({ lang, tab }: { lang: Lang; tab: PairTab }) {
  return (
    <a href={tab.href} className="relative flex min-h-[168px] items-center overflow-hidden rounded-block bg-brand-deep text-on-brand no-underline lg:row-span-2 lg:min-h-0 lg:flex-col lg:items-stretch" data-banner>
      <span className="relative flex min-w-0 max-w-[62%] flex-1 flex-col items-start gap-1 p-4 lg:max-w-none lg:flex-none">
        <span className="text-sm">{t(lang, "items", { n: tab.count })}</span>
        <span className="text-xl font-bold leading-tight lg:text-3xl" lang={foreign(lang)}>{tab.title}</span>
        <span className={cn(GO, "mt-2")}>{t(lang, "explore")}<ChevronRight aria-hidden="true" className="size-4" /></span>
      </span>
      {srcOf(tab.photo) && <span className="grid size-[136px] shrink-0 place-items-center overflow-hidden rounded-card bg-card p-3 max-lg:mr-4 lg:mx-4 lg:mb-4 lg:mt-auto lg:aspect-square lg:h-auto lg:w-auto"><Photo photo={tab.photo} alt="" sizes="(min-width: 1024px) 200px, 136px" /></span>}
    </a>
  );
}
export function Pair({ lang, tabs, n }: { lang: Lang; tabs: PairTab[]; n: number }) {
  const legend = tabs.map((one) => one.title).join(", "), more = ["hidden group-has-[input[value='0']:checked]/pair:inline-flex", "hidden group-has-[input[value='1']:checked]/pair:inline-flex"], pane = ["hidden group-has-[input[value='0']:checked]/pair:block", "hidden group-has-[input[value='1']:checked]/pair:block"], vi = foreign(lang);
  return (
    <section aria-label={legend} className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="groups">
      <div className={`${PANEL} group/pair grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3`}>
        <PairedTabs name={`pair-${n}`} legend={legend} lang={vi} items={tabs.map((one, i) => ({ value: String(i), label: one.title }))} className="justify-self-start" />
        <p className="m-0 max-lg:hidden">{tabs.map((one, i) => <span key={one.id} className={more[i]}><SeeAll href={one.href}>{t(lang, "viewAll")}<span className="sr-only"> {one.title}</span></SeeAll></span>)}</p>
        <div className="col-span-2 mt-3">
          {tabs.map((one, i) => (
            <div key={one.id} className={pane[i]}>
              <div className="[display:grid] grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-x-4 lg:gap-y-2">
                <Banner lang={lang} tab={one} />
                {one.pills.length > 0 && (
                  <ArrowRow lang={lang}>
                    <PillRow label={one.title}>
                      <Pill href={one.href} aria-current="true">{t(lang, "all")}</Pill>
                      {one.pills.map((pill) => <Pill key={pill.href} href={pill.href} photo={srcOf(pill.photo)} lang={vi}>{pill.label}</Pill>)}
                    </PillRow>
                  </ArrowRow>
                )}
                <ul className={`m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,9rem),1fr))] ${GRID_GAP} p-0 lg:grid-cols-4 max-lg:[&>li:nth-child(n+5)]:hidden`} data-grid>
                  {one.items.map((card) => <li key={card.id}><ProductCard lang={lang} product={card} variant="framed" /></li>)}
                </ul>
              </div>
              <a href={one.href} className="mt-4 flex min-h-12 items-center justify-center gap-1 rounded-control bg-tint text-sm font-semibold text-brand no-underline hover:underline lg:hidden">{t(lang, "moreOf", { name: one.title })}<ChevronRight aria-hidden="true" className="size-4" /></a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
export function Brands({ lang, brands, shell }: { lang: Lang; brands: ReturnType<typeof brandTiles>; shell: ShellData }) {
  if (brands.length < 3) return null;
  return (
    <section aria-labelledby="h-brands" className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="brands">
      <div className={PANEL}>
        <div className="mb-4 flex min-h-11 items-center justify-between gap-3 lg:gap-6"><h2 id="h-brands" className="m-0 min-w-0 flex-1 font-display text-base leading-tight text-ink lg:text-xl">{t(lang, "brands")}</h2>{shell.allBrands > brands.length && <SeeAll href={shell.allHref}>{t(lang, "allProducts")}</SeeAll>}</div>
        <ul className={`relative -mx-3 grid list-none auto-cols-[31%] grid-flow-col ${brands.length > 6 ? "grid-rows-2" : "grid-rows-1"} gap-2 overflow-x-auto scroll-px-3 px-3 pb-1 [scrollbar-width:none] ${RAIL_SNAP} max-lg:mask-r-from-[calc(100%-2.5rem)] lg:mx-0 lg:grid-flow-row lg:grid-cols-7 lg:grid-rows-none lg:gap-3 lg:overflow-visible lg:px-0`} data-rail>
          {brands.map((one) => <li key={one.name}><BrandTile name={one.name} href={one.href} className="h-[56px] lg:h-[64px]" /></li>)}
        </ul>
      </div>
    </section>
  );
}
