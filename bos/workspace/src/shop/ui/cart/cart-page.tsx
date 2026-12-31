// origin: a partner's screen, taken over as code and set on the box. The basket. What stands in it comes from the shopper's own browser; what
// it costs, whether it is still there and what is missing until delivery is free are worked out from the store each time it is drawn.
import { ArrowRight, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { ReceiveBasket, ShareBasket } from "./share.tsx";
import { basketOf, writeCart } from "../../lib/cart.ts";
import { deliveryLine, feeOf, toFree } from "../../lib/delivery.ts";
import { money, t } from "../../lib/i18n.ts";
import { foreign, shop, type CartLine as Kept } from "../../lib/now.ts";
import { dealsIn, promises, toCard, type CardProduct, type ShellData } from "../../lib/shell.ts";
import { GRID_GAP, RAIL_SNAP } from "../cards/card-look.ts";
import { ProductCard } from "../cards/product-card.tsx";
import { OwnIcon } from "../kit/own-icon.tsx";
import { dial } from "../shell/header-menus.tsx";
import { CartLine, GoneLine, LaterLine, LINE_COLS } from "./cart-line.tsx";
import { EmptyBasket } from "./empty-basket.tsx";
import { BTN, CARD, ROW, SOLID, TINT } from "./look.ts";
import { CartPerks, giftName } from "../perks/perks.tsx";
import { ToFree } from "./to-free.tsx";
const RAIL = "m-0 mt-3 flex list-none snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [mask-image:linear-gradient(to_right,var(--color-ink)_calc(100%-20px),transparent)] md:scroll-px-5 md:px-5";
const LIKE = "w-[calc((100%-8px)/1.8)] flex-none snap-start min-[600px]:w-[calc((100%-16px)/2.5)] min-[1024px]:w-[calc((100%-16px)/3)] min-[1280px]:w-[calc((100%-24px)/4)]";
/** What happened just now: what the shop has to say of it, and what was taken out, which can be put back. */
export interface Told { previous?: string; note?: string; went?: Kept & { name: string }; later?: boolean }
function ByArea({ shell, of }: { shell: ShellData; of: (phone: string) => ReactNode }) {
  const all = shell.areas.filter((one) => one.phone);
  return <>{all.map((one) => <span key={one.key} className="contents" data-area-only={all.length > 1 ? one.key : undefined}>{of(one.phone)}</span>)}</>;
}
function Cards({ shell, id, title, cards, look = LIKE, rail = RAIL }: { shell: ShellData; id: string; title: string; cards: CardProduct[]; look?: string; rail?: string }) {
  if (!cards.length) return null;
  return (
    <section className={`min-w-0 pb-3 pt-4 ${CARD}`} aria-labelledby={`h-${id}`} data-section={id}>
      <h2 id={`h-${id}`} className="m-0 px-4 font-display text-base md:px-5 lg:text-xl">{title}</h2>
      <ul className={rail}>{cards.map((c) => <li key={c.id} className={look}><ProductCard lang={shell.lang} product={c} variant={shell.card} /></li>)}</ul>
    </section>
  );
}
export function CartPage({ shell, told = {} }: { shell: ShellData; told?: Told }) {
  const lang = shell.lang, { goods, later: kept, seen, set } = shop(), basket = basketOf(), { lines, gone, count, sum, saved, ready } = basket, action = shell.cartHref, later = basketOf(kept).lines;
  const fee = feeOf(lang, basket.goods), all = sum.all + (fee?.cost ?? 0), way = deliveryLine(lang, basket.goods), left = toFree(basket.goods), empty = !lines.length && !gone.length, here = new Set([...lines, ...later].map((one) => one.product.id));
  const like = dealsIn(goods.products).filter((one) => one.photos.length && !here.has(one.id)).slice(0, 8).map((one) => toCard(lang, one)), looked = seen.flatMap((id) => goods.byId.get(id) ?? []).slice(0, 8).map((one) => toCard(lang, one)), policy = shell.policy[0], says = promises(lang, basket.goods).slice(0, 4);
  const undo = (
    <div aria-live="polite" data-undo>
      {told.previous !== undefined && <form action={action} method="post" data-ask className="flex flex-wrap items-center justify-between gap-x-3 py-1 text-sm">
        <input type="hidden" name="restore" value={told.previous} /><input type="hidden" name="previous" value={writeCart(shop().cart)} />
        <span>{t(lang, "sharedAdded")}</span>
        <button name="do" value="restore" type="submit" data-focus className="min-h-11 px-3 font-semibold text-brand">{t(lang, "undo")}</button>
      </form>}
      {told.went && (
        <form action={action} method="post" data-ask className="flex flex-wrap items-center justify-between gap-x-3 py-1 text-sm">
          <input type="hidden" name="id" value={told.went.id} /><input type="hidden" name="qty" value={told.went.qty} />{told.later && <input type="hidden" name="from" value="later" />}
          <span className="min-w-0 flex-1 text-pretty"><span lang={foreign(lang)}>{told.went.name}</span>: {t(lang, told.later ? "laterSaid" : "removed")}</span>
          <button type="submit" name="do" value="undo" data-focus className="min-h-11 cursor-pointer rounded-control px-3 font-semibold text-brand hover:bg-tint">{t(lang, "undo")}</button>
        </form>
      )}
      {told.note && <p className="m-0 py-2 text-sm font-semibold text-sale" role="status">{told.note}</p>}
    </div>
  );
  const keptCard = later.length > 0 && (
    <section className={`min-w-0 px-4 pb-1 pt-4 ${CARD}`} aria-labelledby="h-later" data-section="later">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3"><h2 id="h-later" className="m-0 font-display text-base lg:text-xl">{t(lang, "laterTitle", { n: later.length })}</h2><span className="text-xs text-mute">{t(lang, "laterNote")}</span></div>
      <ul className="m-0 mt-1 list-none p-0">{later.map((one) => <LaterLine key={one.id} lang={lang} line={one} action={action} />)}</ul>
    </section>
  );
  if (empty) return (
    <section className="wrap pt-4" data-part="cart" data-cart-empty>
      <ReceiveBasket lang={lang} />
      {(told.went || told.note) && <div className={`mb-3 px-4 py-1 ${CARD}`}>{undo}</div>}
      <EmptyBasket shell={shell}>
        {keptCard}
        <Cards shell={shell} id="looked" title={t(lang, "looked")} cards={looked} look="w-[46%] min-w-[11rem] shrink-0 md:w-[13rem]" rail={`relative m-0 mt-3 flex list-none overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] md:scroll-px-5 md:px-5 ${GRID_GAP} ${RAIL_SNAP}`} />
      </EmptyBasket>
    </section>
  );
  const go = (className: string) => ready
    ? <a href={shell.checkoutHref} data-to-checkout className={`${SOLID} ${className}`}>{t(lang, "checkoutTitle")}<ArrowRight aria-hidden="true" className="size-4" /></a>
    : <span aria-disabled="true" className={`bg-well text-mute ${className}`}>{t(lang, "checkoutTitle")}</span>;
  return (
    <section className="wrap min-h-[calc(100svh-var(--hd-h))] pt-4" data-part="cart">
      <ReceiveBasket lang={lang} />
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="m-0 font-display text-xl leading-tight lg:text-3xl">{t(lang, "cart")}</h1>
        <span className="text-base text-mute lg:text-xl">{t(lang, "basketCount", { n: count })}</span>
        <a href={shell.allHref} className="ml-auto hidden min-h-11 items-center gap-1 text-sm font-semibold text-brand no-underline hover:underline min-[900px]:inline-flex">{t(lang, "keepShopping")}<ChevronRight aria-hidden="true" className="size-4" /></a>
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-3 min-[900px]:grid-cols-[minmax(0,1fr)_340px] min-[900px]:grid-rows-[auto_1fr] min-[900px]:gap-4 min-[1280px]:grid-cols-[minmax(0,1fr)_368px]">
        <div className={`min-w-0 px-4 pb-1 pt-4 min-[900px]:col-start-1 min-[900px]:row-start-1 ${CARD}`} data-section="lines">
          {(left || way) && (
            <div className="flex items-center gap-2.5 rounded-control bg-tint px-2.5 py-2" data-strip>
              <OwnIcon mark="truck" bare className="size-9" />
              {left ? <ToFree line={t(lang, "toFree", { v: money(lang, left.left) })} come={left.come} />
                : <span className="grid min-w-0 text-pretty leading-snug"><span className="text-sm font-semibold text-brand md:text-base">{way!.line}</span>{way!.note && <span className="text-xs text-brand md:text-sm">{way!.note}</span>}</span>}
            </div>
          )}
          <p className={`m-0 mt-2 hidden border-b border-line pb-2 pt-1 text-xs font-semibold text-mute lg:grid ${LINE_COLS}`} aria-hidden="true">
            <span className="col-span-2">{t(lang, "headProduct")}</span><span className="text-center">{t(lang, "quantity")}</span><span className="text-right">{t(lang, "headTotal")}</span>
          </p>
          <ul className="m-0 list-none bg-card p-0">{lines.map((one) => <CartLine key={one.id} lang={lang} line={one} action={action} />)}{gone.map((id) => <GoneLine key={id} lang={lang} id={id} action={action} />)}</ul>
          {undo}
        </div>
        <aside className="grid min-w-0 gap-3 min-[900px]:sticky min-[900px]:top-[calc(var(--hd-h)+16px)] min-[900px]:col-start-2 min-[900px]:row-span-2 min-[900px]:row-start-1 min-[900px]:gap-4" aria-labelledby="h-sum">
          <section className={`p-4 xl:p-5 ${CARD}`} data-section="sum">
            <h2 id="h-sum" className="m-0 font-display text-base lg:text-xl">{t(lang, "summary")}</h2>
            <p className={`${ROW} mt-3`}><span>{t(lang, "subtotalN", { n: count })}</span><span className="whitespace-nowrap font-semibold tabular-nums">{money(lang, basket.goods)}</span></p>
            {basket.taxed > 0 && <p className={`${ROW} mt-2`}><span>{t(lang, "tax")}</span><span className="whitespace-nowrap font-semibold tabular-nums">{money(lang, sum.tax)}</span></p>}
            {basket.gift && <p className={`${ROW} mt-2`}><span>{giftName(lang, basket.gift)}</span><span className="whitespace-nowrap font-semibold tabular-nums text-ok">{basket.gift.cents ? `−${money(lang, basket.gift.cents)}` : t(lang, "free")}</span></p>}
            {fee && <p className={`${ROW} mt-2`}><span>{t(lang, "delivery")}</span><span className={`text-right font-semibold tabular-nums ${fee.cost === 0 ? "text-ok" : ""}`}>{fee.words}</span></p>}
            <p className={`${ROW} mt-3 border-t border-line pt-3`}><span className="font-semibold">{t(lang, "total")}</span><strong className="min-w-0 text-3xl font-bold tabular-nums [overflow-wrap:anywhere]" data-total>{money(lang, all)}</strong></p>
            {(saved > 0 || (fee && fee.cost === undefined)) && <p className="m-0 mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-mute">
              {fee && fee.cost === undefined && <span>{t(lang, "beforeFee")}</span>}{saved > 0 && <span className="whitespace-nowrap rounded-tag bg-tint px-2 py-0.5 font-semibold text-brand">{t(lang, "savedShort", { v: money(lang, saved) })}</span>}
            </p>}
            <div className="mt-4 grid gap-2">
              {go(BTN)}
              <ShareBasket basket={basket} lang={lang} />
              {!ready && <p className="m-0 text-pretty text-sm text-mute">{t(lang, "notReady")}</p>}
              <ByArea shell={shell} of={(phone) => <a href={`tel:${dial(phone)}`} className={`${TINT} ${BTN} text-sm`}><OwnIcon mark="phone" bare className="size-6 shrink-0" /><span className="min-w-0 text-balance text-center leading-snug">{t(lang, "callOrder")} <span className="whitespace-nowrap tabular-nums">{phone}</span></span></a>} />
              {shell.chats[0] && <a href={shell.chats[0].href} rel="noopener" className={`${TINT} ${BTN} text-sm`}><OwnIcon mark="chat" bare className="size-6 shrink-0" />{shell.chats[0].name}</a>}
              {shell.hours && <p className="m-0 text-pretty text-sm text-mute">{t(lang, "askHours", { h: shell.hours })}</p>}
            </div>
          </section>
          <CartPerks lang={lang} basket={basket} action={action} />
          {says.length > 0 && <section className={`p-4 md:p-5 ${CARD}`} data-section="says">
            <ul className="m-0 grid list-none gap-3 p-0">
              {says.map((one) => (
                <li key={one.id} className="grid grid-cols-[40px_minmax(0,1fr)] items-start gap-3">
                  <OwnIcon mark={one.mark} className="size-10" />
                  <span className="grid gap-0.5"><span className="text-sm font-semibold">{one.title}</span><span className="text-pretty text-xs leading-snug text-mute">{one.text || one.note}</span></span>
                </li>
              ))}
            </ul>
            {policy && <a href={policy.href} hrefLang={policy.hreflang} className="mt-3 inline-flex min-h-11 items-center text-pretty text-sm font-semibold text-brand underline underline-offset-4">{policy.label}</a>}
            <a href={shell.allHref} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-brand no-underline hover:underline">{t(lang, "keepShopping")}<ChevronRight aria-hidden="true" className="size-4" /></a>
          </section>}
        </aside>
        <div className="grid min-w-0 content-start gap-3 min-[900px]:col-start-1 min-[900px]:row-start-2 min-[900px]:gap-4">
          {keptCard}
          <Cards shell={shell} id="like" title={t(lang, "like")} cards={like} />
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center gap-x-2 gap-y-2 rounded-t-block bg-card px-[var(--pad)] pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))] shadow-bar min-[900px]:hidden" data-cart-bar>
        <p className="m-0 mr-auto grid min-w-0 flex-1 basis-[7rem]"><span className="text-xs text-mute">{t(lang, "totalN", { n: count })}</span><strong className="whitespace-nowrap text-xl font-bold tabular-nums">{money(lang, all)}</strong></p>
        {go("inline-flex min-h-12 flex-auto items-center justify-center gap-2 rounded-control px-4 text-base font-semibold no-underline min-[400px]:flex-none")}
      </div>
    </section>
  );
}
