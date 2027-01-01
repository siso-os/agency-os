// origin: a partner's screen, taken over as code and set on the box.
import { Check, X } from "lucide-react";
import { basketOf } from "../../lib/cart.ts";
import { deliveryLine, toFree } from "../../lib/delivery.ts";
import { money, t } from "../../lib/i18n.ts";
import { foreign, href, type Lang } from "../../lib/now.ts";
import { cn } from "../kit/cn.ts";
import { OwnIcon } from "../kit/own-icon.tsx";
import { Photo } from "../product/photo.tsx";
import { PRICE } from "../product/price.tsx";
import { OverPage } from "../shell/over-page.tsx";
import { ToFree } from "./to-free.tsx";
const BTN = "inline-flex min-h-12 flex-1 items-center justify-center rounded-control px-4 text-base font-semibold no-underline";
/** Said the moment something went in, one thing or a whole room: on a phone a sheet, on a wider screen a card under the basket. The script opens it. */
export function AddedMoment({ lang, added }: { lang: Lang; added: readonly string[] | null }) {
  const { lines, goods, count } = basketOf(), went = lines.filter((one) => added?.includes(one.id)).sort((a, z) => z.variant.price! - a.variant.price!), item = went[0], many = went.length > 1, others = (many ? went : lines).filter((one) => one !== item).slice(many ? 0 : -2).slice(0, many ? 3 : 2).reverse();
  if (!item) return <div data-part="added" />;
  const { product, variant } = item, price = variant.price!, was = variant.was, vi = foreign(lang), promise = deliveryLine(lang, goods), way = toFree(goods);
  return (
    <div data-part="added">
      <OverPage aria-labelledby="added-title" data-added-moment
        className="mt-auto max-h-[92svh] w-full overflow-y-auto rounded-t-block bg-card shadow-pop min-[900px]:fixed min-[900px]:inset-auto min-[900px]:right-[max(var(--pad),calc((100vw-var(--wrap))/2+var(--pad)))] min-[900px]:top-[calc(var(--hd-h)+8px)] min-[900px]:z-40 min-[900px]:mt-0 min-[900px]:w-[400px] min-[900px]:rounded-card">
        <div className="relative grid gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] min-[900px]:gap-3 min-[900px]:p-5" data-added-body>
          <button type="button" className="absolute right-2 top-2 grid size-11 place-items-center rounded-full text-brand-deep hover:bg-tint" aria-label={t(lang, "close")} data-added-close><X aria-hidden="true" className="size-5" /></button>
          <div className="-mx-4 grid justify-items-center gap-2 rounded-t-block bg-tint pb-3 pt-5 min-[900px]:mx-0 min-[900px]:flex min-[900px]:items-center min-[900px]:gap-3 min-[900px]:bg-transparent min-[900px]:p-0 min-[900px]:pr-10">
            <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-brand text-on-brand shadow-card min-[900px]:size-11" data-added-art><Check strokeWidth={2.25} className="size-7 min-[900px]:size-6" /></span>
            <div className="grid gap-0.5 text-center min-[900px]:text-left">
              <h2 id="added-title" className="m-0 font-display text-xl leading-tight">{many ? t(lang, "addedMany", { n: went.length }) : t(lang, "addedTitle")}</h2>
              <p className="m-0 text-sm text-mute max-[899px]:hidden">{t(lang, "cartHas", { n: count })}</p>
            </div>
          </div>
          <div className="flex items-center gap-3" data-added-item>
            <span className="size-18 flex-none overflow-hidden rounded-control bg-well min-[900px]:size-12"><Photo of={product} photo={product.photos[Math.max(0, variant.photoAt)]} sizes="72px" alt="" className="p-1" /></span>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="m-0 line-clamp-2 text-sm font-semibold leading-snug" lang={vi}>{product.name}</p>
              {variant.label && <p className="m-0 text-sm text-mute" lang={vi}>{variant.label}</p>}
              <p className="m-0 flex flex-wrap items-baseline gap-x-2">
                <span className={cn(PRICE, "font-semibold", was && "text-sale")}>{money(lang, price)}</span>
                {was && <s className={cn(PRICE, "text-sm text-mute")}>{money(lang, was)}</s>}
              </p>
            </div>
          </div>
          {others.length > 0 && (
            <ul className="m-0 grid list-none gap-3 p-0 max-[899px]:hidden" data-added-others>
              {others.map((o) => (
                <li key={o.id} className="flex items-center gap-3">
                  <span className="size-12 flex-none overflow-hidden rounded-control bg-well"><Photo of={o.product} photo={o.product.photos[Math.max(0, o.variant.photoAt)]} sizes="72px" alt="" className="p-1" /></span>
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <p className="m-0 line-clamp-1 text-sm font-semibold" lang={vi}>{o.product.name}</p>
                    <p className="m-0 flex justify-between gap-2 text-sm text-mute">
                      <span className="truncate" lang={o.variant.label ? vi : undefined}>{o.variant.label || t(lang, "inCart")}</span>
                      <span className={cn(PRICE, "font-semibold text-ink")}>{money(lang, o.total)}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {count > 1 && (
            <p className="m-0 flex items-baseline justify-between gap-3 border-t border-line pt-3">
              <span className="text-sm max-[899px]:hidden">{t(lang, "subtotal")}</span>
              <span className="text-sm min-[900px]:hidden">{t(lang, "cartHas", { n: count })}</span>
              <span className={cn(PRICE, "text-base font-semibold min-[900px]:text-xl")}>{money(lang, goods)}</span>
            </p>
          )}
          {promise && (
            <p className="m-0 flex items-center gap-2 rounded-control bg-tint px-3 py-2 text-sm text-ink" data-added-delivery>
              <OwnIcon mark="truck" bare className="size-7 flex-none" />
              {way ? <ToFree line={t(lang, "toFree", { v: money(lang, way.left) })} come={way.come} /> : (
                <span className="grid text-pretty" lang={vi}>
                  <span className={promise.free ? "font-semibold text-ok" : "font-semibold"}>{promise.line}</span>
                  {promise.note && <span className="text-mute">{promise.note}</span>}
                </span>
              )}
            </p>
          )}
          <div className="flex gap-3">
            <button type="button" className={cn(BTN, "bg-tint text-brand hover:bg-well")} data-added-close>{t(lang, "keepShopping")}</button>
            <a href={href(lang, "cart")} className={cn(BTN, "bg-band text-on-brand hover:bg-brand-deep")}>{t(lang, "viewCart")}</a>
          </div>
        </div>
      </OverPage>
    </div>
  );
}
