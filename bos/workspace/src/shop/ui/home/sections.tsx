// origin: a partner's screen, taken over as code and set on the box. The parts of the first page.
import type { CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { t } from "../../lib/i18n.ts";
import { foreign, foreignShelf, shop, type Lang } from "../../lib/now.ts";
import type { CardProduct, PromiseCard, ShellData } from "../../lib/shell.ts";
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
import { GLAZE_URL, SHOP_SALE, SHOP_SILKS } from "@siso-blocks/bos/marks/shop";
import { srcOf, widthsOf } from "../../lib/images.ts";
import { Ground } from "../kit/ground.tsx";
import { StageGround, standOf } from "../kit/stage.tsx";
import type { brandTiles, dealsView, heroOf, PairTab, panelsOf } from "./home-data.ts";
const PANEL = "rounded-block bg-card p-3 shadow-card lg:p-6", GO = "inline-flex min-h-9 items-center gap-1 rounded-full bg-card px-4 text-[length:var(--text-sm-px)] font-semibold text-brand transition-transform duration-150 [@media(hover:hover)]:hover:translate-x-0.5";
const ROW = `relative -mx-4 flex list-none gap-2 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] ${RAIL_SNAP} max-lg:mask-r-from-[calc(100%-2rem)] max-lg:after:block max-lg:after:w-8 max-lg:after:shrink-0 max-lg:after:content-[''] lg:mx-0 lg:px-0`;
const BRAND_COLS: Record<number, string> = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" };
const PROMISE_COLS = ["", "lg:grid-cols-1", "lg:grid-cols-2", "lg:grid-cols-3", "lg:grid-cols-4"];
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
    <div className="relative grid min-h-[220px] grid-cols-[minmax(0,1fr)_42%] items-center overflow-hidden rounded-block bg-tint text-ink shadow-card lg:h-full lg:min-h-[340px]">
      <div className="relative z-10 flex flex-col items-start gap-2 p-5 lg:p-8">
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
export function Promises({ lang, items }: { lang: Lang; items: PromiseCard[] }) {
  if (!items.length) return null;
  return (
    <section aria-label={t(lang, "promises")} className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="promises">
      <ul className={cn("m-0 grid list-none grid-cols-2 gap-3 rounded-block bg-card p-3.5 text-ink shadow-card lg:gap-6 lg:px-6 lg:py-4", PROMISE_COLS[Math.min(4, items.length)])}>
        {items.map((p) => (
          <li key={p.id} className="flex flex-col items-center gap-2 text-center lg:flex-row lg:items-center lg:gap-3.5 lg:text-left">
            <OwnIcon mark={p.mark} className="size-12 shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <strong className="block text-sm font-semibold leading-snug text-ink">{p.title}</strong>
              {p.note && <span className="mt-0.5 block text-xs leading-normal text-mute">{p.note}</span>}
            </span>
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
      <h2 id="seen-title" className="m-0 font-display text-base font-semibold text-ink lg:text-xl">{t(lang, "goOn")}</h2>
      <ul data-rail className={`relative -mx-[var(--pad)] mb-0 mt-3 flex list-none overflow-x-auto scroll-px-[var(--pad)] px-[var(--pad)] pb-1 [scrollbar-width:none] max-lg:mask-r-from-[calc(100%-2rem)] lg:mx-0 lg:scroll-px-0 lg:px-0 ${GRID_GAP} ${RAIL_SNAP}`}>
        {cards.map((one) => <li key={one.id} className="w-[46%] min-w-[11rem] shrink-0 md:w-[13rem] xl:w-[calc((100%-5*var(--grid-gap-lg))/6)]"><ProductCard lang={lang} product={one} variant="framed" /></li>)}
      </ul>
    </section>
  );
}
export function DealBanner({ lang, deals }: { lang: Lang; deals: Deals_ }) {
  const { art } = shop().set, gift = srcOf(art?.gift);
  return (
    <section aria-label={t(lang, "onSaleN", { n: deals.count })} className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="banner">
      <a href={deals.all} className="group/ban relative block overflow-hidden rounded-block bg-brand-deep text-cream shadow-card no-underline">
        <Ground own={art?.band} kit={SHOP_SILKS.band} />
        <span aria-hidden="true" className="sh-band-scrim pointer-events-none absolute inset-0" />
        <span className="relative flex items-center gap-3 pr-2 lg:gap-5 lg:pr-4">
          <span className="flex min-h-[112px] min-w-0 flex-1 flex-col items-start justify-center gap-1 py-4 pl-5 lg:min-h-[144px] lg:pl-8">
            <span className="text-[length:var(--text-sm-px)] font-semibold text-cream lg:text-[length:var(--text-base-px)]">{t(lang, "onSaleN", { n: deals.count })}</span>
            <span className={cn("font-display font-bold leading-none", gift ? "text-[1.75rem] text-gold lg:text-[2.75rem]" : "text-xl leading-tight text-cream lg:text-3xl")}>{t(lang, "upTo", { n: deals.most })}</span>
            <span className={cn(GO, "mt-1.5")}>{t(lang, "seeNow")}<ChevronRight aria-hidden="true" className="size-4" /></span>
          </span>
          {gift ? (
            <img src={gift} srcSet={widthsOf(gift)} sizes="(min-width: 1024px) 560px, 60vw" alt="" loading="lazy" decoding="async" className="sh-gift pointer-events-none w-auto max-w-[56%] shrink-0 self-end object-contain object-bottom" style={{ aspectRatio: art?.giftShape }} />
          ) : (<>
          <span className="flex shrink-0 items-center gap-1.5 max-lg:[&>*:nth-child(n+3)]:hidden md:gap-2.5 max-sm:hidden">
            {deals.photos.slice(0, 3).map((one, idx) => (
              <span key={one} className={cn("grid size-14 place-items-center overflow-hidden rounded-card bg-card p-1.5 shadow-pop transition-transform duration-200 md:size-[76px] md:p-2", idx % 2 === 1 && "md:-translate-y-1 [@media(hover:hover)]:group-hover/ban:translate-y-0")}>
                <Photo photo={one} sizes="76px" alt="" />
              </span>
            ))}
          </span>
          <img src={SHOP_SALE.src} srcSet={SHOP_SALE.srcSet} sizes="(min-width: 1024px) 310px, 200px" width={SHOP_SALE.width} height={SHOP_SALE.height} alt="" loading="lazy" decoding="async" className="pointer-events-none h-[80px] w-auto shrink-0 self-center object-contain sm:h-[104px] lg:-my-2 lg:h-[158px]" style={{ filter: GLAZE_URL }} />
          </>)}
        </span>
      </a>
    </section>
  );
}
export function Deals({ lang, deals }: { lang: Lang; deals: Deals_ }) {
  const { tabs } = deals;
  return (
    <section id="deals" aria-label={t(lang, "todayDeals")} className="wrap mt-(--section) scroll-mt-[calc(var(--hd-h)+12px)] lg:mt-(--section-lg)" data-section="deals">
      <div className="overflow-hidden rounded-block border border-tint-line bg-tint" data-tabs>
        {tabs.map((one, i) => <input key={one.key} type="radio" name="deals" id={`deals-${one.key}`} defaultChecked={i === 0} className="sr-only" aria-label={one.label} />)}
        <ul className="m-0 flex list-none overflow-x-auto p-0 [scrollbar-width:none] max-lg:mask-r-from-[calc(100%-2rem)] max-lg:after:block max-lg:after:w-8 max-lg:after:shrink-0 max-lg:after:content-['']" data-tab-list>
          {tabs.map((one, i) => (
            <li key={one.key} className="shrink-0 lg:min-w-0 lg:flex-1">
              <label htmlFor={`deals-${one.key}`} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 whitespace-nowrap px-3 text-sm font-semibold text-mute transition-colors hover:text-ink lg:px-4 lg:text-base">
                {i === 0 && <OwnIcon mark="gift" bare className="size-7" />}{one.label}
              </label>
            </li>
          ))}
        </ul>
        <div data-tab-panels>
          {tabs.map((one) => (
            <div key={one.key} className="hidden p-3 lg:p-4" data-deal-tab>
              {one.pills.length > 0 && (
                <ArrowRow lang={lang} className="mb-3">
                  <PillRow label={one.label}>
                    <Pill href={one.href} data-g="" aria-current="true" surface="ground">{t(lang, "all")}</Pill>
                    {one.pills.map((pill) => <Pill key={pill.g} href={pill.href} data-g={pill.g} surface="ground" lang={foreignShelf(lang, pill.label)}>{pill.label}</Pill>)}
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
  const hasPhoto = !!srcOf(tab.photo);
  return (
    <a href={tab.href} className="group/pb relative isolate flex min-h-[126px] items-center justify-between gap-3 overflow-hidden rounded-block bg-brand-deep text-cream no-underline lg:row-span-2 lg:min-h-0 lg:flex-col lg:items-stretch lg:justify-between" data-banner>
      <StageGround stage={tab.stage} sizes="(min-width: 1024px) 560px, 100vw" />
      <span aria-hidden="true" className="sh-stage-scrim pointer-events-none absolute inset-0" />
      <span className="relative z-10 flex min-w-0 max-w-[62%] flex-1 flex-col items-start gap-1 p-4 lg:max-w-none lg:flex-none lg:p-5">
        <span className="text-xs font-semibold text-cream">{t(lang, "items", { n: tab.count })}</span>
        <span className="font-display text-xl font-bold leading-tight text-cream lg:text-3xl" lang={foreignShelf(lang, tab.title)}>{tab.title}</span>
        <span className={cn(GO, "mt-2.5")}>{t(lang, "explore")}<ChevronRight aria-hidden="true" className="size-4" /></span>
      </span>
      {hasPhoto && (
        <span className="sh-cutout relative z-10 mr-3 grid h-[102px] w-[118px] shrink-0 place-items-end max-lg:ml-auto lg:absolute lg:inset-x-2 lg:bottom-[var(--stand)] lg:mr-0 lg:h-[220px] lg:w-auto lg:place-items-center" style={{ "--stand": `${standOf(tab.stage)}%` } as CSSProperties}>
          <Photo photo={tab.photo} alt="" sizes="(min-width: 1024px) 216px, 118px" className="max-h-full max-w-full object-contain transition-[transform] duration-200 ease-out [@media(hover:hover)]:group-hover/pb:scale-105" />
        </span>
      )}
    </a>
  );
}
export function Pair({ lang, tabs, n }: { lang: Lang; tabs: PairTab[]; n: number }) {
  const legend = tabs.map((one) => one.title).join(", "), more = ["hidden group-has-[input[value='0']:checked]/pair:inline-flex", "hidden group-has-[input[value='1']:checked]/pair:inline-flex"], pane = ["hidden group-has-[input[value='0']:checked]/pair:block", "hidden group-has-[input[value='1']:checked]/pair:block"];
  return (
    <section aria-label={legend} className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="groups">
      <div className={`${PANEL} group/pair grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3`}>
        <PairedTabs name={`pair-${n}`} legend={legend} items={tabs.map((one, i) => ({ value: String(i), label: one.title, lang: foreignShelf(lang, one.title) }))} className="justify-self-start" />
        <p className="m-0 max-lg:hidden">{tabs.map((one, i) => <span key={one.id} className={more[i]}><SeeAll href={one.href}>{t(lang, "viewAll")}<span className="sr-only"> {one.title}</span></SeeAll></span>)}</p>
        <div className="col-span-2 mt-3">
          {tabs.map((one, i) => (
            <div key={one.id} className={pane[i]}>
              <div className="[display:grid] grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-x-4 lg:gap-y-2.5">
                <Banner lang={lang} tab={one} />
                {one.pills.length > 0 && (
                  <ArrowRow lang={lang}>
                    <PillRow label={one.title}>
                      <Pill href={one.href} aria-current="true">{t(lang, "all")}</Pill>
                      {one.pills.map((pill) => <Pill key={pill.href} href={pill.href} photo={srcOf(pill.photo)} lang={foreignShelf(lang, pill.label)}>{pill.label}</Pill>)}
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
  const cols = BRAND_COLS[brands.length] ?? "lg:grid-cols-7";
  return (
    <section aria-labelledby="h-brands" className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="brands">
      <div className={PANEL}>
        <div className="mb-4 flex min-h-11 items-center justify-between gap-3 lg:gap-6"><h2 id="h-brands" className="m-0 min-w-0 flex-1 font-display text-base leading-tight text-ink lg:text-xl">{t(lang, "brands")}</h2>{shell.allBrands > brands.length && <SeeAll href={shell.allHref}>{t(lang, "allProducts")}</SeeAll>}</div>
        <ul className={cn("relative -mx-3 grid list-none auto-cols-[31%] grid-flow-col gap-2 overflow-x-auto scroll-px-3 px-3 pb-1 [scrollbar-width:none] max-lg:mask-r-from-[calc(100%-2.5rem)] lg:mx-0 lg:grid-flow-row lg:grid-rows-none lg:gap-3 lg:overflow-visible lg:px-0", brands.length > 6 ? "grid-rows-2" : "grid-rows-1", RAIL_SNAP, cols)} data-rail>
          {brands.map((one) => <li key={one.name}><BrandTile name={one.name} href={one.href} className="h-[56px] lg:h-[64px]" /></li>)}
        </ul>
      </div>
    </section>
  );
}
export function Panels({ lang, items }: { lang: Lang; items: ReturnType<typeof panelsOf> }) {
  if (!items.length) return null;
  return (
    <section aria-label={t(lang, "footAbout")} className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="panels">
      <ul className={cn("relative -mx-[var(--pad)] m-0 flex list-none gap-3 overflow-x-auto scroll-px-[var(--pad)] px-[var(--pad)] pb-1 [scrollbar-width:none] max-md:mask-r-from-[calc(100%-2rem)] md:mx-0 md:grid md:gap-4 md:overflow-visible md:px-0", items.length === 1 ? "md:grid-cols-1" : items.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3", RAIL_SNAP)} data-rail>
        {items.map((one) => {
          const inner = (
            <span className="relative isolate flex aspect-[16/9] h-full w-full flex-col justify-center overflow-hidden rounded-block bg-brand-deep text-cream shadow-card">
              {typeof one.picture === "string"
                ? <span className="pointer-events-none absolute inset-0"><Photo photo={one.picture} fit="cover" alt="" sizes="(min-width: 768px) 420px, 84vw" /></span>
                : <img src={one.picture.src} srcSet={one.picture.srcSet} sizes="(min-width: 768px) 420px, 84vw" width={one.picture.width} height={one.picture.height} alt="" loading="lazy" decoding="async" className="pointer-events-none absolute inset-0 size-full object-cover" />}
              <span aria-hidden="true" className="sh-why-scrim pointer-events-none absolute inset-0" data-dark={one.dark} />
              <span className={cn("relative z-10 flex flex-col gap-1.5 p-4 lg:p-6", one.dark ? "max-w-[58%]" : "max-w-[68%]")}>
                <strong className="font-display text-lg font-bold leading-tight text-cream lg:text-xl" lang={foreign(lang)}>{one.title}</strong>
                {one.note && <span className="text-xs leading-relaxed text-cream lg:text-sm" lang={foreign(lang)}>{one.note}</span>}
              </span>
            </span>
          );
          return <li key={one.id} className="w-[82%] shrink-0 md:w-auto">{one.href ? <a href={one.href} className="block h-full no-underline">{inner}</a> : inner}</li>;
        })}
      </ul>
    </section>
  );
}
