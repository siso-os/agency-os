// origin: siso build. The head of a category: a room from edge to edge, and in it the category's own things, each as large as it is beside the
// others. Every one is a link, and walks up to its own page (`live.ts`).
import { ChevronRight } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { makeKey, makeSize } from "../../../base/make.tsx";
import { offOf, type Product } from "../../goods.ts";
import { sizedFor, srcOf, widthsOf } from "../../lib/images.ts";
import { money, t } from "../../lib/i18n.ts";
import { foreign, foreignShelf, shop } from "../../lib/now.ts";
import type { WideRoom } from "../../lib/scenery.ts";
import { productHref } from "../../lib/shell.ts";
import type { Lined } from "../../lineup.ts";
import type { Piece } from "../../room.ts";
import { cn } from "../kit/cn.ts";
import { LampWash, LampShine } from "../lamp-light.tsx";
import type { ListView } from "./list-data.ts";

const vars = (all: Record<`--${string}`, string | number>) => all as CSSProperties;
const LOGO = "grid h-11 w-[104px] shrink-0 place-items-center rounded-control bg-card px-2 text-center text-sm font-semibold leading-tight text-ink no-underline shadow-card hover:brightness-95 aria-[current=true]:bg-tint";

function Standing({ lang, piece, eager, evening }: { lang: ListView["lang"]; piece: Piece; eager: boolean; evening: boolean }) {
  const { stand, product, variant } = piece, src = srcOf(stand.alone)!, price = money(lang, variant.price!), called = [product.name, variant.label].filter(Boolean).join(", "), lit = evening ? stand.light : undefined;
  return (
    <li className="hd-place" data-hung={stand.hung} style={vars({ "--w": stand.wide!, "--shape": stand.shape!, "--alone": `url("${sizedFor(src, 1)}")` })}>
      <a href={productHref(lang, product, variant.id)} className="hd-thing" aria-label={`${called}, ${price}`}>
        {lit && <LampWash light={lit} />}
        <img src={src} srcSet={widthsOf(src)} sizes="(min-width: 1024px) 320px, 40vw" alt="" loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} />
        {lit && <LampShine light={lit} />}
      </a>
      <span aria-hidden="true" className="hd-tag rounded-full bg-card px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink shadow-card">{price}</span>
    </li>
  );
}
/** `all`: every thing of this category, before anybody narrowed it down. */
export function RoomHead({ view, all, title, own, lined, room, crumbs }: { view: ListView; all: Product[]; title: string; /** The name is written by the house, in its own language. */ own: boolean; lined: Lined; room: WideRoom; crumbs: ReactNode }) {
  const lang = view.lang, sale = all.filter((one) => one.state !== "out" && offOf(one.price, one.was) > 0), name = own ? foreignShelf(lang, title) : undefined, makes = view.brands.slice(0, 4);
  const words = sale.length < all.length ? t(lang, "onSaleN", { n: sale.length }) : t(lang, "upTo", { n: Math.max(0, ...sale.map((one) => offOf(one.price, one.was))) });
  return (
    <section className="hd" data-section="category-head" data-room data-worktop={room.worktop || undefined} data-evening={room.evening || undefined} data-lies={room.lies || undefined}
      style={vars({ "--ratio": Math.round(room.shape * 1000) / 1000, "--foot": room.foot, "--side": lined.side[0], "--tall": lined.tall[0], "--side-few": lined.side[1], "--tall-few": lined.tall[1] })}>
      <div aria-hidden="true" className="hd-ground">
        <img src={room.own ? srcOf(room.src) ?? room.src : room.src} srcSet={room.srcSet ?? widthsOf(room.src)} sizes="100vw" alt="" loading="eager" decoding="sync" fetchPriority="high" />
        <span className="hd-shade" />
      </div>
      {crumbs}
      <div className="wrap hd-in">
        <div className="hd-words">
          <div className="min-w-0">
            <h1 className="hd-name m-0 font-display" lang={name}>{title}</h1>
            <p className="m-0 text-sm lg:text-base" aria-live="polite" data-part="title-count">{t(lang, "items", { n: view.count })}</p>
          </div>
          {sale.length > 0 && (
            // On a phone a long name needs the whole line; the same choice is the first one under the room.
            <a href={`${view.here}?sale=1`} data-ask className={cn("inline-flex min-h-11 max-w-full shrink-0 items-center gap-1 rounded-full bg-card pl-4 pr-3 text-sm font-semibold text-brand no-underline shadow-card hover:brightness-95 lg:mt-4", title.length > 16 && "max-sm:hidden")}>
              {words}<ChevronRight aria-hidden="true" className="size-4" strokeWidth={2.5} />
            </a>
          )}
          {makes.length > 1 && (
            <div className="hd-makes" data-part="tiles">
              <ul aria-label={t(lang, "brands")} className="m-0 flex list-none flex-wrap gap-2 p-0">
                {makes.map((one) => {
                  const mark = shop().house.makes?.[makeKey(one.value)], size = mark ? makeSize(mark.wide) : null;
                  return (
                    <li key={one.value}>
                      <a href={one.href} data-ask data-again={`tile ${one.value}`} data-brand-tile={mark ? "" : undefined} aria-current={one.on ? "true" : undefined} className={LOGO}>
                        {mark && size ? <img src={mark.url} width={Math.round(size.width * 1.3)} height={Math.round(size.height * 1.3)} alt={one.label} title={one.label} loading="lazy" decoding="async" draggable={false} className="max-h-[62%] max-w-[86%] object-contain mix-blend-multiply" /> : <span lang={foreign(lang)}>{one.label}</span>}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
        <div className="hd-row"><ul>{lined.things.map((one, n) => <Standing key={one.variant.id} lang={lang} piece={one} eager={n < 3} evening={room.evening} />)}</ul></div>
      </div>
    </section>
  );
}
