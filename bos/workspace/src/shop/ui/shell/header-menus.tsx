// origin: a partner's screen, taken over as code and set on the box.
import { ChevronDown, ChevronRight, MapPin, MessageCircle, ReceiptText } from "lucide-react";
import type { ReactNode } from "react";
import { basketOf } from "../../lib/cart.ts";
import { deliveryLine } from "../../lib/delivery.ts";
import { money, t } from "../../lib/i18n.ts";
import { ASK } from "../../ask/words.ts";
import { foreign, href, shop } from "../../lib/now.ts";
import { productHref, type ShellData } from "../../lib/shell.ts";
import { Photo } from "../product/photo.tsx";
import { cn } from "../kit/cn.ts";
import { OwnIcon, type OwnIconName } from "../kit/own-icon.tsx";
const POP = "z-50 bg-card text-ink shadow-pop max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:max-h-[85dvh] max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:rounded-t-block max-lg:px-4 max-lg:pb-[calc(16px+env(safe-area-inset-bottom))] max-lg:pt-2 " +
  "lg:absolute lg:top-[calc(100%+10px)] lg:w-[380px] lg:rounded-block lg:p-4 " +
  "transition-[transform,opacity] duration-200 ease-out starting:opacity-0 max-lg:starting:[transform:translateY(24px)] lg:starting:[transform:translateY(-6px)]";
const BTN = "flex h-[52px] shrink-0 cursor-pointer list-none items-center gap-2 rounded-control bg-paper/15 pl-2 pr-3 text-cream hover:bg-paper/25 [&::-webkit-details-marker]:hidden";
/** What a phone dials: the figures, and the plus of a country. */
export const dial = (said: string) => said.replace(/[^\d+]/g, "");
export function IconTile({ Icon, mark, size = 36 }: { Icon?: typeof MapPin; mark?: OwnIconName; size?: 36 | 40 }) {
  return (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center rounded-control bg-card", size === 36 ? "size-9" : "size-10")}>
      {mark ? <OwnIcon mark={mark} bare className={size === 36 ? "size-7" : "size-8"} /> : Icon ? <Icon className="size-5 text-brand" /> : null}
    </span>
  );
}
const Backdrop = () => <span aria-hidden="true" data-sheet-backdrop className="fixed inset-x-0 bottom-0 top-0 z-40 bg-ink/40 lg:top-[var(--hd-h)]" />;
const Handle = () => <span aria-hidden="true" className="mx-auto mb-3 block h-1 w-10 rounded-full bg-line lg:hidden" />;
export function AreaWord({ data, of }: { data: ShellData; of: (a: ShellData["areas"][number]) => ReactNode }) {
  return <>{data.areas.map((a) => <span key={a.key} data-area-only={a.key}>{of(a)}</span>)}</>;
}
export function AreaMenu({ data }: { data: ShellData }) {
  const lang = data.lang;
  return (
    <details className="relative" data-area-menu data-header-sheet data-close-outside>
      <summary className={cn(BTN, "hidden lg:flex")}>
        <IconTile mark="pin" />
        <span className="flex flex-col leading-tight">
          <span className="text-[length:var(--text-xs-px)] text-cream">{t(lang, "area")}</span>
          <span className="flex items-center gap-1 whitespace-nowrap text-[length:var(--text-sm-px)] font-semibold"><AreaWord data={data} of={(a) => a.name} /><ChevronDown aria-hidden="true" className="size-4" /></span>
        </span>
      </summary>
      <Backdrop />
      <div className={cn(POP, "lg:left-0")} role="radiogroup" aria-labelledby="area-title">
        <Handle />
        <p id="area-title" className="m-0 text-base font-semibold">{t(lang, "areaTitle")}</p>
        <p className="m-0 mt-1 text-sm text-mute">{t(lang, "areaNote")}</p>
        {data.areas.map((a) => (
          <label key={a.key} className="mt-3 flex cursor-pointer items-center gap-3 rounded-control bg-well p-3 has-[:checked]:bg-tint has-[:checked]:shadow-[inset_0_0_0_1.5px_var(--color-brand)]">
            <IconTile mark="pin" size={40} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{a.name}</span>
              {a.place && <span className="block text-xs text-mute">{a.place.label}</span>}
              {a.phone && <span className="block text-xs text-mute"><span className="whitespace-nowrap tabular-nums">{a.phone}</span></span>}
            </span>
            <input type="radio" name="area" value={a.key} defaultChecked={a.key === data.area} data-area-pick className="size-5 shrink-0 accent-brand" />
          </label>
        ))}
        {data.placesHref && <a href={data.placesHref} className="mt-2 flex min-h-11 items-center justify-center gap-1 text-sm font-semibold text-brand no-underline hover:underline">{t(lang, "areaAll")}<ChevronRight aria-hidden="true" className="size-4" /></a>}
      </div>
    </details>
  );
}
export function HotlineRows({ data, tone = "light" }: { data: ShellData; tone?: "light" | "glass" }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {data.areas.filter((a) => a.phone).map((a) => (
        <li key={a.id} data-area-first={a.key}>
          <a href={`tel:${dial(a.phone)}`} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control p-2.5 no-underline", tone === "light" ? "bg-well text-ink" : "border border-paper/20 bg-paper/10 text-cream")}>
            <IconTile mark="headset" size={40} />
            <span className="min-w-0 flex-1 basis-[8rem]">
              <span className={cn("block text-xs", tone === "light" ? "text-mute" : "text-cream")}>{a.name}</span>
              <span className="block whitespace-nowrap text-base font-bold tabular-nums">{a.phone}</span>
            </span>
            <span className={cn("inline-flex min-h-9 shrink-0 items-center rounded-full px-4 text-sm font-semibold", tone === "light" ? "bg-brand text-on-brand" : "bg-gold text-brand-deep")}>{t(data.lang, "callUs")}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
export function ChatButtons({ data, className, tone = "tint" }: { data: ShellData; className?: string; tone?: "tint" | "white" }) {
  if (!data.chats.length) return null;
  return (
    <ul className={cn("m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2 p-0", className)}>
      {data.chats.map((one) => (
        <li key={one.id}><a href={one.href} rel="noopener" className={cn("flex min-h-11 items-center justify-center gap-2 rounded-control px-2 text-sm font-semibold no-underline hover:underline", tone === "tint" ? "bg-tint text-brand" : "bg-card text-ink")}>
          <MessageCircle aria-hidden="true" className="size-5" />{one.name}
        </a></li>
      ))}
    </ul>
  );
}
export function HelpMenu({ data }: { data: ShellData }) {
  const lang = data.lang, phones = data.areas.some((one) => one.phone);
  const links = [...(shop().set.ask ? [{ label: ASK[lang].link, href: href(lang, "ask"), hreflang: undefined, Icon: MessageCircle }] : []), ...data.policy.map((one) => ({ ...one, Icon: ReceiptText })), ...(data.placesHref ? [{ label: t(lang, "placesTitle"), href: data.placesHref, hreflang: undefined, Icon: MapPin }] : [])];
  return (
    <details className="relative" data-help-menu data-header-sheet data-close-outside>
      <summary className={cn(BTN, "hidden lg:flex")}>
        <IconTile mark="headset" />
        <span className="sr-only xl:hidden">{t(lang, "help")}</span>
        <span className="hidden flex-col leading-tight xl:flex">
          <span className="whitespace-nowrap text-[length:var(--text-xs-px)] text-cream">{t(lang, "help")} {data.hours}</span>
          <span className="whitespace-nowrap text-[length:var(--text-sm-px)] font-semibold tabular-nums"><AreaWord data={data} of={(a) => a.phone} /></span>
        </span>
      </summary>
      <Backdrop />
      <div className={cn(POP, "lg:right-0")} role="group" aria-labelledby="help-title">
        <Handle />
        <p className="m-0 mb-3 flex items-baseline justify-between gap-3"><strong id="help-title" className="text-base font-semibold">{t(lang, "helpTitle")}</strong><span className="whitespace-nowrap text-sm text-mute">{data.hours}</span></p>
        {phones && <HotlineRows data={data} />}
        <ChatButtons data={data} className="mt-2" />
        {links.length > 0 && <ul className="m-0 mt-3 list-none border-t border-line p-0">
          {links.map((l) => (
            <li key={l.href} className="border-b border-line last:border-0">
              <a href={l.href} hrefLang={l.hreflang} className="flex min-h-12 items-center gap-3 text-sm text-ink no-underline hover:text-brand">
                <l.Icon aria-hidden="true" className="size-5 text-brand" strokeWidth={1.5} />
                <span className="flex-1">{l.label}</span><ChevronRight aria-hidden="true" className="size-4 text-mute" />
              </a>
            </li>
          ))}
        </ul>}
      </div>
    </details>
  );
}
/** How many are in the basket, on every button that leads to it. */
export const CountPart = () => {
  const { count } = basketOf();
  return <span data-part="count" data-cart-count hidden={!count} className={cn("h-[20px] min-w-[20px] rounded-full bg-gold px-[5px] text-center text-[length:var(--text-xs-px)] font-semibold leading-[20px] text-brand-deep")}>{count || ""}</span>;
};
type ToCart = Pick<ShellData, "cartHref" | "lang">;
const cartSays = (data: ToCart) => { const { count } = basketOf(); return count ? t(data.lang, "cartWithCount", { n: count }) : t(data.lang, "cart"); };
export function CartLink({ data, always = false }: { data: ToCart; always?: boolean }) {
  return (
    <a href={data.cartHref} data-cart-link aria-label={cartSays(data)} data-says={t(data.lang, "cartWithCount", { n: "#" })}
      className={cn("relative grid size-[48px] shrink-0 place-items-center rounded-control bg-card no-underline", !always && "lg:hidden")}>
      <OwnIcon mark="cart" bare className="size-[30px]" />
      <span className="absolute right-0.5 top-0.5"><CountPart /></span>
    </a>
  );
}
export function BasketMenu({ data }: { data: ShellData }) {
  return (
    <details className="relative hidden lg:block" data-basket-menu data-close-outside>
      <summary className={BTN} data-cart-link aria-label={cartSays(data)} data-says={t(data.lang, "cartWithCount", { n: "#" })}>
        <IconTile mark="cart" />
        <span aria-hidden="true" className="hidden whitespace-nowrap text-[length:var(--text-sm-px)] font-semibold xl:inline">{t(data.lang, "cart")}</span>
        <CountPart />
      </summary>
      <Backdrop />
      <div className={cn(POP, "lg:right-0 lg:w-[400px]")} role="group" aria-labelledby="basket-title"><BasketPanel data={data} /></div>
    </details>
  );
}
export function BasketPanel({ data }: { data: ShellData }) {
  const lang = data.lang, { lines, count, goods } = basketOf(), way = deliveryLine(lang, goods);
  return (
    <div data-part="basket">
      <p className="m-0 flex items-baseline justify-between gap-3"><strong id="basket-title" className="text-base font-semibold">{t(lang, "cart")}</strong>{count > 0 && <span className="text-sm text-mute">{t(lang, "basketCount", { n: count })}</span>}</p>
      {!lines.length ? <p className="m-0 mt-2 text-sm text-mute">{t(lang, "cartEmpty")}</p> : (
        <>
          <ul className="m-0 mt-2 max-h-[45vh] list-none overflow-y-auto p-0">
            {lines.map((one) => (
              <li key={one.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-control bg-well"><Photo of={one.product} photo={one.product.photos[Math.max(0, one.variant.photoAt)]} sizes="48px" alt="" /></span>
                <span className="min-w-0 flex-1"><a className="block text-pretty text-sm font-semibold text-ink no-underline hover:text-brand" href={productHref(lang, one.product, one.id)} lang={foreign(lang)}>{one.product.name}</a>
                  {one.variant.label && <span className="block text-xs text-mute" lang={foreign(lang)}>{one.variant.label}</span>}</span>
                <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{one.qty} × {money(lang, one.variant.price!)}</span>
              </li>
            ))}
          </ul>
          {way && <p className="m-0 mt-3 flex items-center gap-2 rounded-control bg-tint px-3 py-2 text-xs text-brand-deep"><OwnIcon mark="truck" bare className="size-6 shrink-0" /><span>{[way.line, way.note].filter(Boolean).join(" · ")}</span></p>}
          <p className="m-0 mt-3 flex items-baseline justify-between gap-3"><span className="text-sm">{t(lang, "subtotal")}</span><strong className="whitespace-nowrap text-xl font-bold tabular-nums">{money(lang, goods)}</strong></p>
          <p className="m-0 mt-3 grid grid-cols-2 gap-2">
            <a href={data.cartHref} className="flex min-h-11 items-center justify-center rounded-control bg-tint text-sm font-semibold text-brand no-underline hover:underline">{t(lang, "viewCart")}</a>
            <a href={data.checkoutHref} className="flex min-h-11 items-center justify-center rounded-control bg-band text-sm font-semibold text-on-brand no-underline hover:bg-brand-deep">{t(lang, "order")}</a>
          </p>
        </>
      )}
    </div>
  );
}
