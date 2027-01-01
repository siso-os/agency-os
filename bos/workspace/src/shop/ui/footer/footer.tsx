// origin: a partner's screen, taken over as code and set on the box.
import { ChevronDown, ChevronRight, MapPin } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { t } from "../../lib/i18n.ts";
import { giftWords } from "../../gift.ts";
import { ASK } from "../../ask/words.ts";
import { knowHref, knownOf } from "../../lib/know.ts";
import { askHref, shop, href, foreign } from "../../lib/now.ts";
import { searchHref, visitsOf, type PlaceInfo, type ShellData } from "../../lib/shell.ts";
import { cn } from "../kit/cn.ts";
import { RAIL_SNAP } from "../cards/card-look.ts";
import { ChatButtons, HotlineRows, IconTile } from "../shell/header-menus.tsx";
import { HouseName } from "../shell/header.tsx";
import { BrandTile } from "../shell/brand-tile.tsx";
import { SHOP_SILKS } from "@siso-blocks/bos/marks/shop";
import { Ground } from "../kit/ground.tsx";
import { OwnIcon } from "../kit/own-icon.tsx";
const LINK = "inline-flex min-h-11 items-center text-cream no-underline underline-offset-4 [overflow-wrap:anywhere] hover:underline lg:min-h-8";
const FOLD = "group/f rounded-control border border-paper/20 bg-paper/10 px-4 lg:border-0 lg:bg-transparent lg:px-0 lg:[&::details-content]:block lg:[&::details-content]:[content-visibility:visible]";
const SUMMARY = "flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold lg:pointer-events-none lg:min-h-0 lg:pb-3 lg:text-sm [&::-webkit-details-marker]:hidden";
const CARD = "flex w-[80%] max-w-[20rem] shrink-0 flex-col rounded-block border border-paper/20 bg-paper/10 p-4 lg:w-auto lg:max-w-none";
const PILL = "mt-auto inline-flex min-h-11 items-center gap-1 self-start rounded-full bg-paper/15 px-4 text-sm font-semibold text-cream no-underline hover:bg-paper/25";
function PlaceCard({ icon, title, children, first }: { icon: ReactNode; title: string; children: ReactNode; first?: number }) {
  return (
    <li className={CARD} data-area-first={first}>
      <p className="m-0 mb-2 flex items-center gap-3 text-base">{icon}<strong className="font-semibold">{title}</strong></p>
      {children}
    </li>
  );
}
export function Footer({ shell, slim = false, noPromises = false }: { shell: ShellData; slim?: boolean; noPromises?: boolean }) {
  const lang = shell.lang, vi = foreign(lang), shade = shop().set.art?.foot ? shop().set.art?.footShade : undefined, help = shell.areas.some((one) => one.phone) || shell.chats.length > 0;
  const known = slim ? [] : knownOf(lang).map((one) => ({ label: one.title, href: knowHref(lang, one.id), hreflang: undefined })), asks = shop().set.ask ? [{ label: ASK[lang].title, href: askHref(lang), hreflang: undefined }] : [], visits = known.length && visitsOf(lang).length ? [{ label: ASK[lang].topic.open, href: knowHref(lang, "open"), hreflang: undefined }] : [];
  const groups = [{ id: "about", title: t(lang, "footAbout"), links: [...shell.about, ...asks] }, { id: "policies", title: t(lang, shell.policy.length ? "footPolicies" : "knowTitle"), links: [...known, ...visits, ...shell.policy] }].filter((g) => g.links.length > 0);
  const place = (p: PlaceInfo) => (
    <>
      <p className="m-0 mb-3 text-sm leading-relaxed text-cream" lang={vi}>{p.address}</p>
      <a href={p.map} rel="noopener" className={PILL}>{t(lang, "directions")}<span className="sr-only"> {p.label}</span><ChevronRight aria-hidden="true" className="size-4" /></a>
    </>
  );
  const near = shell.areas.filter((a) => a.place), places = near.length + shell.offices.length + (shell.stores.length ? 1 : 0);
  const showPromises = !slim && !noPromises && shell.promises.length > 0;
  const brandCols = ({ 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" } as Record<number, string>)[shell.brands.length] ?? "lg:grid-cols-7";
  return (
    <footer className={cn("relative overflow-x-clip rounded-t-block bg-foot text-cream lg:rounded-none", slim ? "mt-10" : showPromises ? "mt-20 lg:mt-24" : "mt-10 lg:mt-14")} data-footer-slim={slim || undefined} data-footer>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-t-block lg:rounded-none">
        <Ground own={shop().set.art?.foot} kit={SHOP_SILKS.footer} />
        <span className="sh-foot-scrim absolute inset-0" style={shade === undefined ? undefined : ({ "--foot-shade": `${shade}%` } as CSSProperties)} />
      </span>
      <div className="wrap relative">
        {!slim && (<>
          {showPromises && (
            <ul className={cn("m-0 -mt-12 grid list-none grid-cols-2 gap-x-3 gap-y-5 rounded-block bg-card p-4 text-ink shadow-card lg:gap-6 lg:px-8 lg:py-6", ["", "lg:grid-cols-1", "lg:grid-cols-2", "lg:grid-cols-3", "lg:grid-cols-4"][shell.promises.length])} data-promise-card>
              {shell.promises.map((p) => (
                <li key={p.id} className="flex flex-col items-center gap-2 text-center lg:flex-row lg:items-center lg:gap-4 lg:text-left">
                  <OwnIcon mark={p.mark} className="size-12 shrink-0" />
                  <span className="min-w-0"><strong className="block text-sm font-semibold">{p.title}</strong>{p.note && <span className="mt-0.5 block text-xs text-mute">{p.note}</span>}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="[display:grid] grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-6 pt-8 lg:grid-cols-[1fr_1.3fr_0.85fr_1.15fr] lg:pt-10">
            <div data-seller>
              <a href={shell.homeHref} className="inline-flex min-h-11 items-center no-underline" aria-label={shell.name}><HouseName data={shell} size={40} /></a>
              {shop().set.giftQuotes && <a className={LINK} href={href(lang, "quote")}>{giftWords[lang].title}</a>}
              {shell.tagline && <p className="m-0 mt-2 text-sm text-cream" lang={vi}>{shell.tagline}</p>}
            </div>
            {help && (
              <section data-help aria-label={t(lang, "footHelp")}>
                <p className="m-0 mb-2 flex items-baseline justify-between gap-3 text-sm"><strong className="text-base font-semibold">{t(lang, "footHelp")}</strong><span className="whitespace-nowrap">{shell.hours}</span></p>
                <HotlineRows data={shell} tone="glass" />
                <ChatButtons data={shell} className="mt-2" tone="white" />
              </section>
            )}
            {groups.map((g) => (
              <details key={g.id} className={FOLD}>
                <summary className={SUMMARY}><h2 id={`ft-${g.id}`} className="m-0 text-inherit">{g.title}</h2><ChevronDown aria-hidden="true" className="size-5 transition-[transform] group-open/f:rotate-180 lg:hidden" /></summary>
                <nav aria-labelledby={`ft-${g.id}`}>
                  <ul className="m-0 list-none p-0 pb-3 text-sm">
                    {g.links.map((l) => <li key={l.href}><a href={l.href} hrefLang={l.hreflang} className={LINK}>{l.label}</a></li>)}
                  </ul>
                </nav>
              </details>
            ))}
          </div>
          {places > 0 && (
            <section id="places" data-places aria-labelledby="ft-places" className="mt-8 scroll-mt-[calc(var(--hd-h)+16px)]">
              <h2 id="ft-places" className="m-0 mb-3 text-base font-semibold">{t(lang, "placesTitle")}</h2>
              <ul className={`relative -mx-[var(--pad)] flex list-none gap-3 overflow-x-auto scroll-px-[var(--pad)] px-[var(--pad)] pb-1 [scrollbar-width:none] ${RAIL_SNAP} max-lg:mask-r-from-[calc(100%-2rem)] max-lg:after:block max-lg:after:w-8 max-lg:after:shrink-0 max-lg:after:content-[''] lg:mx-0 lg:grid ${places === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"} lg:gap-4 lg:overflow-visible lg:px-0`} data-rail>
                {near.map((a) => <PlaceCard key={a.key} first={a.key} title={a.place!.label} icon={<IconTile mark="store" />}>{place(a.place!)}</PlaceCard>)}
                {shell.offices.map((p) => <PlaceCard key={p.id} title={p.label} icon={<IconTile mark="pin" />}>{place(p)}</PlaceCard>)}
                {shell.stores.length > 0 && (
                  <PlaceCard title={t(lang, "storesCount", { n: shell.stores.length })} icon={<IconTile mark="truck" />}>
                    <details className="group/k mt-auto">
                      <summary className={cn(PILL, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>{t(lang, "storesSee")}<ChevronDown aria-hidden="true" className="size-4 transition-[transform] group-open/k:rotate-180" /></summary>
                      <ul className="m-0 mt-3 list-none space-y-3 p-0">
                        {shell.stores.map((p) => (
                          <li key={p.id} className="text-sm leading-relaxed"><strong className="block font-semibold" lang={vi}>{p.label}</strong><span lang={vi}>{p.address}</span>{" "}
                            <a href={p.map} rel="noopener" className={cn(LINK, "gap-1 lg:min-h-8")}><MapPin aria-hidden="true" className="size-3.5" />{t(lang, "directions")}<span className="sr-only" lang={vi}> {p.label}</span></a></li>
                        ))}
                      </ul>
                    </details>
                  </PlaceCard>
                )}
              </ul>
            </section>
          )}
          {shell.brands.length > 2 && (
            <section data-brands aria-labelledby="ft-brands" className="mt-8">
              <h2 id="ft-brands" className="m-0 mb-3 text-base font-semibold">{t(lang, "menuBrands")}</h2>
              <ul className={cn("m-0 grid list-none grid-cols-3 gap-2 p-0", brandCols)}>
                {shell.brands.map((b) => <li key={b.name}><BrandTile name={b.name} href={searchHref(lang, b.name)} className="h-[44px]" /></li>)}
              </ul>
            </section>
          )}
        </>)}
        <div className={cn("flex flex-col gap-4 text-xs text-cream lg:flex-row lg:items-center lg:justify-between", slim ? "py-6" : "mt-8 border-t border-paper/15 pb-24 pt-4 lg:pb-6")} data-legal>
          <div>
            {shell.seller && <p className="m-0 whitespace-pre-line" lang={vi}>{shell.seller}</p>}
            <p className={cn("m-0", shell.seller && "mt-1")}>© {shell.year} {shell.name}</p>
          </div>
          {shell.other && <a href={shell.other.href} hrefLang={shell.other.hreflang} lang={shell.other.hreflang}
            className="inline-flex min-h-11 items-center self-start rounded-full bg-paper/15 px-4 text-sm font-semibold text-cream no-underline hover:bg-paper/25">{shell.other.label}</a>}
        </div>
      </div>
    </footer>
  );
}
