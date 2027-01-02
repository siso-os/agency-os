// origin: a partner's screen, taken over as code and set on the box.
import { Check, MessageCircle, Minus, Phone, Plus, ShoppingBag } from "lucide-react";
import { isColourFamily } from "../../../colours.ts";
import { mostShown } from "../../../lib/cart.ts";
import { canBuy, MOST } from "../../../goods.ts";
import { t } from "../../../lib/i18n.ts";
import { foreign, type Lang } from "../../../lib/now.ts";
import { dial } from "../../shell/header-menus.tsx";
import { chosenVariant, type BuyView } from "../product-data.ts";
export const BUY_FORM_ID = "buy-form";
const STEP = "grid size-[44px] flex-none place-items-center text-brand transition-colors hover:bg-tint disabled:text-line-strong disabled:hover:bg-transparent [&_svg]:size-4";
const PRESS = "inline-flex min-h-12 select-none items-center justify-center gap-2 rounded-control text-base font-semibold no-underline transition-[background-color,opacity,transform] duration-150 active:translate-y-px [&_svg]:size-5 [&_svg]:shrink-0";
export const ADD_CLASS = `${PRESS} bg-tint text-brand hover:bg-well aria-busy:cursor-progress`;
export const NOW_CLASS = `${PRESS} bg-band text-on-brand hover:bg-brand-deep`;
/** Both words of the button stand there; the script shows the second one for a moment. */
export function AddLabel({ lang, icon = "max-[419px]:hidden" }: { lang: Lang; icon?: string }) {
  return (
    <>
      <ShoppingBag aria-hidden="true" className={`${icon} group-aria-busy/add:hidden`} /><span className="text-balance group-aria-busy/add:hidden">{t(lang, "addToCart")}</span>
      <Check aria-hidden="true" className="mo-yes hidden group-aria-busy/add:block" strokeWidth={3} /><span className="hidden group-aria-busy/add:inline">{t(lang, "adding")}</span>
    </>
  );
}
function Quantity({ lang, most }: { lang: Lang; most: number }) {
  return (
    <>
      <div className="grid content-center">
        <label htmlFor="buy-qty" className="text-sm font-semibold">{t(lang, "quantity")}</label>
        <span className="text-xs text-mute" data-part="most">{most < MOST ? t(lang, "qtyLeft", { n: most }) : t(lang, "qtyMax", { n: most })}</span>
      </div>
      <div className="flex items-stretch overflow-hidden rounded-control bg-well" data-qty>
        <button type="button" className={STEP} aria-label={t(lang, "decrease")} aria-controls="buy-qty" disabled data-step="-1"><Minus aria-hidden="true" /></button>
        <input id="buy-qty" name="qty" type="number" inputMode="numeric" min={1} max={most} defaultValue={1}
          className="min-w-0 flex-1 bg-transparent text-center text-base font-semibold tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
        <button type="button" className={STEP} aria-label={t(lang, "increase")} aria-controls="buy-qty" disabled={most <= 1} data-step="1"><Plus aria-hidden="true" /></button>
      </div>
    </>
  );
}
/** What of it lies in the basket already, or else what the buttons lead to. */
export function Held({ view, chosen }: { view: Pick<BuyView, "lang" | "product" | "cart" | "cartHref">; chosen: string | null }) {
  const { lang, product: { variants }, cart } = view, here = cart.find((l) => l.id === chosen), others = variants.filter((v) => v.label && cart.some((l) => l.id === v.id));
  const has = here ? t(lang, "basketHas", { n: here.qty }) : others.length ? t(lang, "basketHasOther", { label: others.map((v) => v.label).join(", ") }) : null;
  return (
    <p className="col-span-2 m-0 text-center text-sm text-mute" data-part="held">
      {has ? <><span lang={here ? undefined : foreign(lang)}>{has}</span> <a className="-my-3 inline-block py-3 font-semibold text-brand underline-offset-[3px]" href={view.cartHref}>{t(lang, "seeBasket")}</a></> : t(lang, "buyNowHint")}
    </p>
  );
}
export function Buy({ view, chosen }: { view: BuyView; chosen: string | null }) {
  const { lang, product: p, shell } = view, v = chosenVariant(view, chosen);
  const active = v ?? (p.variants.length === 1 ? p.variants[0]! : null);
  const buyable = active ? canBuy(active) : !!view.firstBuy;
  if (!buyable) {
    const phones = shell.areas.filter((one) => one.phone).slice(0, 2), chat = shell.chats[0];
    const uncertain = active ? active.supply?.askDays !== undefined : p.variants.some((one) => one.supply?.askDays !== undefined);
    const out = active ? active.state === "out" : p.state === "out";
    if (!phones.length && !chat) return <p className="m-0 px-4 text-sm text-mute md:px-5" data-section="buy" data-part="buy" data-out>{t(lang, uncertain ? "checkAvailability" : out ? "outNote" : "askNote")}</p>;
    return (
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12.5rem),1fr))] gap-3 px-4 md:px-5" data-section="buy" data-part="buy" data-out>
        {phones.map((one) => (
          <a key={one.id} className={`${NOW_CLASS} px-3`} href={`tel:${dial(one.phone)}`} data-area-only={phones.length > 1 ? one.key : undefined}>
            <Phone aria-hidden="true" />{t(lang, "callUs")} {one.phone}
          </a>
        ))}
        {chat && <a className={`${ADD_CLASS} px-3`} href={chat.href} rel="noopener"><MessageCircle aria-hidden="true" />{t(lang, uncertain ? "checkAvailability" : out ? "askBack" : "askPriceOf")}</a>}
      </div>
    );
  }
  const hiddenAdd = (p.variants.length === 1 || isColourFamily(p)) ? (active?.id ?? p.variants[0]!.id) : null;
  return (
    <div className="px-4 md:px-5" data-section="buy" data-part="buy">
      <form id={BUY_FORM_ID} className="grid grid-cols-2 gap-3" action={view.cartHref} method="post" data-add>
        {hiddenAdd && <input type="hidden" name="add" value={hiddenAdd} />}
        <Quantity lang={lang} most={active ? mostShown(active) : MOST} />
        <button type="submit" className={`${ADD_CLASS} group/add px-3`} data-add-button><AddLabel lang={lang} /></button>
        <button type="submit" name="go" value="checkout" className={`${NOW_CLASS} px-3`}>{t(lang, "buyNow")}</button>
        <Held view={view} chosen={active?.id ?? chosen} />
        <p className="col-span-2 m-0 text-center text-sm font-semibold text-sale empty:-mt-3" role="status" data-part="note" />
      </form>
    </div>
  );
}
