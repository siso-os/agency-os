// origin: a partner's screen, taken over as code and set on the box.
import { logoTag, seenOn, squareOf } from "@siso-blocks/bos";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../kit/cn.ts";
import { OwnIcon } from "../kit/own-icon.tsx";
import type { ShellData } from "../../lib/shell.ts";
import { t } from "../../lib/i18n.ts";
import { shop } from "../../lib/now.ts";
import { MegaMenu } from "./category-menu.tsx";
import { AreaMenu, AreaWord, BasketMenu, CartLink, dial, HelpMenu } from "./header-menus.tsx";
/** Its own colours where they can be seen on the bar, gold on green; else its outline, or a plate under it. */
const ONBAR = { day: "light", night: "dark", none: "colour" } as const;
/** The logo of the house where it has one, on the bar's own ground; else its name. */
export function HouseName({ data, size, className }: { data: ShellData; size: number; className?: string }) {
  return data.logo
    ? <span className={className} dangerouslySetInnerHTML={{ __html: logoTag(data.logo, data.name, size, data.bar === "plain" ? undefined : ONBAR[seenOn(data.logo, data.bar === "ink" ? "#16181d" : shop().site?.look ?? shop().house.look) ?? "none"]) }} />
    : <span className={cn("whitespace-nowrap font-display text-[length:var(--text-xl-px)] leading-none text-cream", className)}>{data.name}</span>;
}
function Logo({ data }: { data: ShellData }) {
  const name = `${data.name}, ${t(data.lang, "home")}`, small = squareOf(data.logo ?? undefined);
  return (
    <>
      <a href={data.homeHref} aria-label={name} className="grid size-[48px] shrink-0 place-items-center rounded-control bg-card no-underline lg:hidden">
        {small ? <span className="flex" dangerouslySetInnerHTML={{ __html: logoTag(small, data.name, 36, "light") }} /> : <span className="text-[length:var(--text-xl-px)] font-bold leading-none text-brand">{data.name.slice(0, 1)}</span>}
      </a>
      <a href={data.homeHref} aria-label={name} className="hidden min-h-[44px] shrink-0 items-center no-underline lg:flex"><HouseName data={data} size={40} /></a>
    </>
  );
}
function hasTickerData(data: ShellData) {
  return data.ticker.length > 0 || data.areas.filter((one) => one.name).length > 1 || !!data.placesHref || !!data.other;
}
function Ticker({ data }: { data: ShellData }) {
  const areas = data.areas.filter((one) => one.name);
  if (!hasTickerData(data)) return null;
  return (
    <div className="h-[28px] bg-brand-deep text-[length:var(--text-xs-px)] text-cream" data-ticker>
      <div className="wrap flex h-full items-center gap-3">
        <div className="relative h-full min-w-0 flex-1 overflow-hidden">
          <ul className="m-0 h-full list-none p-0 lg:flex lg:items-center lg:gap-6 xl:gap-8" data-ticker-items data-n={data.ticker.length}>
            {data.ticker.map((x, i) => (
              <li key={x} style={i ? { animationDelay: `${i * 4 - 0.4}s` } : undefined} className="absolute inset-y-0 left-0 flex items-center gap-2 whitespace-nowrap lg:static lg:[&:nth-child(n+5)]:hidden xl:[&:nth-child(n+5)]:flex">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-gold" />{x}
              </li>
            ))}
          </ul>
        </div>
        {areas.length > 1 && <a href={data.placesHref ?? "#main"} data-area-toggle className="relative z-[1] -my-2 flex h-[44px] shrink-0 items-center gap-1 font-semibold text-cream no-underline lg:hidden [&>*]:relative">
          <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-[24px] -translate-y-1/2 rounded-full bg-paper/15" />
          <span aria-hidden="true" className="ml-0.5 grid size-5 place-items-center rounded-full bg-card"><OwnIcon mark="pin" bare className="size-4" /></span>
          <span className="sr-only">{t(data.lang, "area")}: </span><AreaWord data={data} of={(a) => a.name} /><ChevronDown aria-hidden="true" className="mr-2 size-3.5" />
        </a>}
        <ul className="m-0 hidden shrink-0 list-none items-center gap-5 p-0 lg:flex">
          {[...(data.placesHref ? [{ label: t(data.lang, "placesTitle"), href: data.placesHref, hreflang: undefined }] : []), ...(data.other ? [data.other] : [])].map((l) => (
            <li key={l.href}><a href={l.href} hrefLang={l.hreflang} className="whitespace-nowrap text-cream no-underline hover:underline">{l.label}</a></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
export function Header({ data, children }: { data: ShellData; children?: ReactNode }) {
  return (
    <header className={cn("sticky z-30 bg-band text-cream lg:top-0", hasTickerData(data) ? "top-[-28px]" : "top-0")} data-header data-bar-look={data.bar}>
      <Ticker data={data} />
      <div className="wrap flex h-[64px] items-center gap-2 lg:h-[72px] lg:gap-3">
        <Logo data={data} />
        <MegaMenu data={data} />
        {data.areas.length > 1 && <AreaMenu data={data} />}
        {children}
        {(data.areas.some((one) => one.phone) || data.chats.length > 0) && <HelpMenu data={data} />}
        <BasketMenu data={data} />
        <CartLink data={data} />
      </div>
    </header>
  );
}
export function HeaderEnclosed({ data }: { data: ShellData }) {
  return (
    <header className="sticky top-0 z-30 bg-band text-cream" data-header>
      <div className="wrap [display:grid] h-[60px] grid-cols-[1fr_auto_1fr] items-center lg:h-[76px]">
        <div className="flex">
          {data.areas.filter((a) => a.phone).map((a) => (
            <a key={a.key} data-area-only={a.key} href={`tel:${dial(a.phone)}`} className="flex min-h-[44px] min-w-[44px] items-center gap-2 text-sm font-semibold text-cream no-underline">
              <OwnIcon mark="phone" bare className="size-[26px]" />
              <span className="max-md:sr-only">{t(data.lang, "callUs")} {a.phone}</span>
            </a>
          ))}
        </div>
        <a href={data.homeHref} className="flex min-h-[44px] items-center no-underline" aria-label={`${data.name}, ${t(data.lang, "home")}`}>
          <HouseName data={data} size={36} />
        </a>
        <div className="flex justify-end"><CartLink data={data} always /></div>
      </div>
    </header>
  );
}
