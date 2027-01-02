// origin: a partner's screen, taken over as code and set on the box.
import { canBuy } from "../../../goods.ts";
import { money, t } from "../../../lib/i18n.ts";
import { foreign } from "../../../lib/now.ts";
import { cn } from "../../kit/cn.ts";
import { OwnIcon } from "../../kit/own-icon.tsx";
import { Photo } from "../../product/photo.tsx";
import { dial } from "../../shell/header-menus.tsx";
import { chosenVariant, type BuyView } from "../product-data.ts";
import { ADD_CLASS, AddLabel, BUY_FORM_ID, NOW_CLASS } from "./buy.tsx";
const PLACE = cn("fixed inset-x-0 bottom-0 z-40 transition-[transform,visibility] duration-200 ease-out",
  "max-[899px]:rounded-t-block max-[899px]:bg-card max-[899px]:px-[var(--pad)] max-[899px]:pb-[max(0.625rem,env(safe-area-inset-bottom))] max-[899px]:pt-2.5 max-[899px]:shadow-bar",
  "min-[900px]:pointer-events-none min-[900px]:bottom-4");
const CARD = "flex flex-wrap items-center gap-2 min-[900px]:pointer-events-auto min-[900px]:flex-nowrap min-[900px]:gap-3 min-[900px]:rounded-card min-[900px]:bg-card min-[900px]:p-2.5 min-[900px]:pr-3 min-[900px]:shadow-pop";
const COLS = ["grid-cols-2", "grid-cols-[44px_minmax(0,1fr)_minmax(0,1fr)]", "grid-cols-[44px_44px_minmax(0,1fr)_minmax(0,1fr)]"] as const;
const SIDE = "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-control text-xs font-medium text-ink no-underline hover:bg-tint min-[900px]:hidden";
export function StickyActions({ view, chosen }: { view: BuyView; chosen: string | null }) {
  const { lang, shell, product } = view, phones = shell.areas.filter((one) => one.phone).slice(0, 2), chat = shell.chats[0], cols = COLS[Number(phones.length > 0) + Number(!!chat)];
  const active = chosenVariant(view, chosen) ?? (product.variants.length === 1 ? product.variants[0]! : null);
  const buyable = active ? canBuy(active) : !!view.firstBuy;
  if (!buyable) {
    const label = active?.supply?.askDays !== undefined ? t(lang, "checkAvailability") : active?.state === "out" ? t(lang, "stateOut") : t(lang, "askPrice");
    return (
      <div className="flex w-full items-center justify-end gap-2 min-[900px]:w-auto" data-part="sticky-actions">
        <span className="text-sm font-semibold text-mute">{label}</span>
        {chat && <a href={chat.href} target="_blank" rel="noopener noreferrer" className={cn(ADD_CLASS, "px-4")}>{t(lang, "chat")}</a>}
      </div>
    );
  }
  return (
    <div className={cn("grid w-full gap-1 min-[900px]:flex min-[900px]:w-auto min-[900px]:gap-3", cols)} data-part="sticky-actions">
      {phones.map((one) => <a key={one.id} href={`tel:${dial(one.phone)}`} data-area-only={phones.length > 1 ? one.key : undefined} className={SIDE} aria-label={`${t(lang, "callUs")} ${one.phone}`}>
        <OwnIcon mark="phone" bare className="size-7" />
        <span aria-hidden="true">{t(lang, "callUs")}</span>
      </a>)}
      {chat && <a href={chat.href} target="_blank" rel="noopener noreferrer" className={SIDE} aria-label={chat.name}>
        <OwnIcon mark="chat" bare className="size-7" />
        <span aria-hidden="true" className="max-w-full truncate">{t(lang, "chat")}</span>
      </a>}
      <button type="submit" form={BUY_FORM_ID} className={cn(ADD_CLASS, "group/add min-w-0 px-1.5 text-balance max-[389px]:text-sm min-[900px]:shrink-0 min-[900px]:px-5")} data-add-button><AddLabel lang={lang} icon="max-[899px]:hidden" /></button>
      <button type="submit" form={BUY_FORM_ID} name="go" value="checkout" className={cn(NOW_CLASS, "min-w-0 px-1.5 text-balance max-[389px]:text-sm min-[900px]:px-8")}>{t(lang, "buyNow")}</button>
    </div>
  );
}
/** The buying bar: at the foot of a phone from the start, on a wider screen once the button of the page has gone out of sight. */
export function StickyBuy({ view, chosen }: { view: BuyView; chosen: string | null }) {
  if (!view.firstBuy) return null;
  return (
    <div data-section="sticky-buy"
      className={cn(PLACE, "min-[900px]:not-data-[shown]:invisible min-[900px]:not-data-[shown]:translate-y-[calc(100%+1rem)]", "max-[899px]:data-[hid]:invisible max-[899px]:data-[hid]:translate-y-full")}>
      <div className="mx-auto max-w-[var(--wrap)] min-[900px]:px-[var(--pad)]">
        <div className={CARD}>
          <BarThing view={view} chosen={chosen} />
          <StickyActions view={view} chosen={chosen} />
        </div>
      </div>
    </div>
  );
}
export function BarThing({ view, chosen }: { view: BuyView; chosen: string | null }) {
  const { lang, product } = view, v = chosenVariant(view, chosen), price = v ? v.price : product.price, was = v ? v.was : product.was, sale = was !== null && price !== null && was > price;
  return (
    <div className="contents" data-part="bar">
      <span className="size-14 flex-none overflow-hidden rounded-control bg-well max-[899px]:hidden"><Photo of={product} photo={product.photos[v && v.photoAt >= 0 ? v.photoAt : 0]} sizes="56px" alt="" className="p-1" /></span>
      <div className="min-w-0 flex-1 max-[899px]:hidden" lang={foreign(lang)}>
        <p className="m-0 line-clamp-2 text-sm font-semibold">{product.name}</p>
        {v && product.variants.length > 1 && <p className="m-0 text-xs text-mute">{v.label}</p>}
      </div>
      <p className="m-0 flex flex-col items-end max-[899px]:hidden">
        <span className={cn("whitespace-nowrap text-xl font-bold tabular-nums", sale && "text-sale")}>{price === null ? t(lang, "askPrice") : money(lang, price)}</span>
        {sale && <s className="whitespace-nowrap text-xs tabular-nums text-mute">{money(lang, was)}</s>}
      </p>
    </div>
  );
}
