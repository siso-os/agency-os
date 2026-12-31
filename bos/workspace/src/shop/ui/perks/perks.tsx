// origin: siso build. What a brand's shop gives beyond the thing itself, where somebody buys: again and again, a card with points, and what goes off for
// going together. Each is a form the server answers; nothing here says what something costs by itself.
import { Check, Gift as GiftIcon, Repeat } from "lucide-react";
import type { Order } from "../../../base/model.ts";
import { sayOf } from "../../../shop-brand/front.ts";
import type { Gift } from "../../../shop-brand/rewards.ts";
import type { Basket } from "../../lib/cart.ts";
import { money } from "../../lib/i18n.ts";
import { href, shop, type Lang } from "../../lib/now.ts";
import type { ShellData } from "../../lib/shell.ts";
import { frontIn, goesOn } from "../../perks.ts";
import { CARD } from "../cart/look.ts";
import { everyOf, sayPerk } from "./words.ts";

const day = (lang: Lang, at: string) => new Intl.DateTimeFormat(lang === "vi" ? "vi-VN" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${at}T00:00:00Z`));
const low = (lang: Lang, weeks: number) => { const words = everyOf(lang, weeks); return words.charAt(0).toLowerCase() + words.slice(1); };
export const giftName = (lang: Lang, one: Gift): string => (one.off ? sayPerk(lang, "off", { sum: money(lang, one.off) }) : sayOf(one.name, lang));
const H = "m-0 flex items-center gap-2 font-display text-base", PICK = "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control px-3.5 text-sm font-semibold shadow-[inset_0_0_0_1px_var(--color-line-strong)] aria-pressed:bg-ink aria-pressed:text-card aria-pressed:shadow-none", ACT = "inline-flex min-h-11 flex-none cursor-pointer items-center rounded-control bg-tint px-3.5 text-sm font-semibold text-brand hover:bg-well";

/** Beside the basket: whether it comes again, and what their points bring. Nothing stands here that the shop does not offer. */
export function CartPerks({ lang, basket, action }: { lang: Lang; basket: Basket; action: string }) {
  const front = frontIn(shop().set), again = front?.deal?.again, card = shop().purse?.card, gifts = card && front?.plan ? front.plan.gifts : [];
  return (
    <>
      {again && again.weeks.length > 0 && (
        <section className={`p-4 xl:p-5 ${CARD}`} data-section="again" aria-labelledby="h-again">
          <h2 id="h-again" className={H}><Repeat aria-hidden="true" className="size-5" />{sayPerk(lang, "againTitle")}</h2>
          <form action={action} method="post" data-ask className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="do" value="again" />
            {[0, ...again.weeks].map((n) => <button key={n} type="submit" name="weeks" value={n} aria-pressed={(basket.again ?? 0) === n} className={PICK}>{n ? everyOf(lang, n) : sayPerk(lang, "once")}{n > 0 && again.off > 0 && <b>{sayPerk(lang, "saves", { n: again.off })}</b>}</button>)}
          </form>
          <p className="m-0 mt-3 text-pretty text-xs leading-snug text-mute">{sayPerk(lang, "againSays")}</p>
        </section>
      )}
      {card && gifts.length > 0 && (
        <section className={`p-4 xl:p-5 ${CARD}`} data-section="points" aria-labelledby="h-points">
          <h2 id="h-points" className={H}><GiftIcon aria-hidden="true" className="size-5" />{sayPerk(lang, "card")}<span className="ml-auto text-sm font-semibold text-brand tabular-nums">{sayPerk(lang, "have", { n: card.points.toLocaleString(lang) })}</span></h2>
          <ul className="m-0 mt-2 grid list-none p-0">{gifts.map((one) => { const on = basket.gift?.id === one.id, short = one.points - card.points; return (
            <li key={one.id} className="flex min-h-14 items-center gap-3 border-t border-line first:border-0"><span className="grid min-w-0 flex-1"><b className="text-sm">{giftName(lang, one)}</b><small className="text-xs text-mute tabular-nums">{sayPerk(lang, "have", { n: one.points.toLocaleString(lang) })}</small></span>
              {short > 0 && !on ? <span className="text-xs text-mute tabular-nums">{sayPerk(lang, "need", { n: short.toLocaleString(lang) })}</span> : <form action={action} method="post" data-ask><input type="hidden" name="do" value="gift" /><button type="submit" name="gift" value={on ? "" : one.id} className={ACT}>{on && <Check aria-hidden="true" className="mr-1 size-4" />}{sayPerk(lang, on ? "unuse" : "use")}</button></form>}</li>
          ); })}</ul>
        </section>
      )}
    </>
  );
}
/** In the sum at the checkout. */
export function PerkRows({ lang, basket }: { lang: Lang; basket: Basket }) {
  const percent = basket.lines.find((one) => one.percent)?.percent;
  return <>
    {basket.cut > 0 && percent && <p className="sum-row"><span>{sayPerk(lang, "together", { n: Number(percent).toLocaleString(lang) })}</span><span className="co-price text-ok">−{money(lang, basket.cut)}</span></p>}
    {basket.gift && <p className="sum-row"><span>{sayPerk(lang, "gift", { n: basket.gift.points, name: giftName(lang, basket.gift) })}</span>{basket.gift.cents > 0 && <span className="co-price text-ok">−{money(lang, basket.gift.cents)}</span>}</p>}
    {basket.again && <p className="sum-row"><span>{sayPerk(lang, "again")}</span><span>{everyOf(lang, basket.again)}</span></p>}
  </>;
}
/** What they agree to when the basket is to come again. */
export const PerkTerms = ({ lang, basket }: { lang: Lang; basket: Basket }) => (basket.again ? <p data-again-terms>{sayPerk(lang, "againTerms", { every: low(lang, basket.again) })}</p> : null);

/** On the page of an order: when it comes again, with the way out of it, and what it brings to their card. */
export function OrderPerks({ order, shell }: { order: Order; shell: ShellData }) {
  const lang = shell.lang, { last, brings, purse } = shop().told ?? {}, head = last ?? order, again = head.placed?.again, on = goesOn(head), action = href(lang, `orders/${order.web!.key}`), card = purse?.card;
  if (!order.placed?.again && !card) return null;
  return (
    <div className="mt-6 grid gap-3" data-order-perks>
      {order.placed?.again && again && (
        <section className={`p-4 md:p-5 ${CARD}`} aria-labelledby="h-od-again"><h2 id="h-od-again" className={H}><Repeat aria-hidden="true" className="size-5" />{sayPerk(lang, "again")}</h2>
          <p className="m-0 mt-2 text-pretty text-sm" role="status">{on ? sayPerk(lang, "againLine", { every: low(lang, again.weeks), day: day(lang, again.next) }) : sayPerk(lang, "stopped")}{on && again.held ? ` ${sayPerk(lang, "held")}` : ""}</p>
          {on && <form action={action} method="post" className="mt-3 flex flex-wrap gap-2"><button type="submit" name="do" value="skip" className={ACT}>{sayPerk(lang, "skip")}</button><button type="submit" name="do" value="stop" className={PICK}>{sayPerk(lang, "stop")}</button></form>}
          {head.id !== order.id && head.web && <p className="m-0 mt-3 text-sm"><a className="font-semibold text-brand" href={href(lang, `orders/${head.web.key}`)}>{sayPerk(lang, "onward", { n: head.number })}</a></p>}
        </section>
      )}
      {card && <section className={`p-4 md:p-5 ${CARD}`} aria-labelledby="h-od-card"><h2 id="h-od-card" className={H}><GiftIcon aria-hidden="true" className="size-5" />{sayPerk(lang, "card")}</h2>
        <p className="m-0 mt-2 text-pretty text-sm"><b>{sayPerk(lang, "have2", { n: card.points.toLocaleString(lang) })}</b>{brings && order.state !== "over" && order.state !== "cancelled" ? ` ${sayPerk(lang, "brings", { n: brings.toLocaleString(lang) })}` : ""}</p>
        <p className="m-0 mt-1 text-pretty text-xs text-mute">{sayPerk(lang, "cardOn")}</p></section>}
    </div>
  );
}
