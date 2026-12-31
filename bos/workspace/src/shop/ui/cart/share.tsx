import { shareOf, writeCart, type Basket } from "../../lib/cart.ts";
import { money, t } from "../../lib/i18n.ts";
import { href, shop, type Lang } from "../../lib/now.ts";
import { BTN, CARD, SOLID, TINT } from "./look.ts";

export function ShareBasket({ basket, lang }: { basket: Basket; lang: Lang }) {
  const hash = shareOf(basket);
  if (!hash) return null;
  const link = href(lang, "cart") + hash;
  const message = basket.lines.map(({ product, variant, qty, total }) => [product.name, variant.label, "× " + qty, money(lang, total)].filter(Boolean).join(" ")).join("\n");
  return <div className="mt-2 grid gap-1">
    <button type="button" className={BTN + " " + TINT} data-share={link} data-done={t(lang, "linkCopied")} hidden>{t(lang, "shareCart")}</button>
    <button type="button" className="min-h-11 text-sm font-semibold text-brand" data-share={link} data-message={message} data-done={t(lang, "messageCopied")} hidden>{t(lang, "chatCart")}</button>
    <textarea className="min-h-12 w-full min-w-0 text-sm" aria-label={t(lang, "shareCart")} data-paste="" readOnly hidden />
  </div>;
}

export function ReceiveBasket({ lang }: { lang: Lang }) {
  return <form hidden data-received="" data-ask="" method="post" action={href(lang, "cart")} className={CARD + " mb-4 grid gap-3 p-4"}>
    <h2 className="m-0 font-display text-xl">{t(lang, "sharedCart")}</h2>
    <p className="m-0 text-sm text-mute">{t(lang, "cartUnchanged")}</p>
    <input type="hidden" name="previous" value={writeCart(shop().cart)} />
    <ul className="m-0 grid list-none gap-2 p-0" data-shared-lines="" />
    <p role="status" className="m-0 text-sm text-sale" data-share-error="" hidden>{t(lang, "cannotShare")}</p>
    <div className="flex flex-wrap gap-2" data-share-actions="" hidden>
      <button type="submit" name="do" value="merge" className={BTN + " " + SOLID}>{t(lang, "mergeCart")}</button>
      {shop().cart.length > 0 && <button type="submit" name="do" value="replace" className={BTN + " " + TINT}>{t(lang, "useCart")}</button>}
    </div>
    <button type="button" data-dismiss-share="" className="min-h-11 text-sm text-mute">{t(lang, "close")}</button>
  </form>;
}
