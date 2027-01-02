// origin: a partner's screen, taken over as code and set on the box.
import { money, stateText, t } from "../../lib/i18n.ts";
import { shotOf, srcOf } from "../../lib/images.ts";
import { foreign, type Lang } from "../../lib/now.ts";
import type { CardProduct } from "../../lib/shell.ts";
import type { CardLook as CardVariant } from "../../settings.ts";
import { Photo } from "../product/photo.tsx";
import { offOf, Price } from "../product/price.tsx";
import { StockState } from "../product/stock-state.tsx";
import { cn } from "../kit/cn.ts";
import * as L from "./card-look.ts";
type Props = { lang: Lang; product: CardProduct; variant: CardVariant; eager?: boolean };
const LIFT = "transition-[transform] duration-200 ease-out [@media(hover:hover)]:group-hover/card:scale-[1.04]";
/** Where the photo of it in a room comes to lie. The script brings it when it is asked for (`dress`), so a list weighs no more for it. */
const second = (p: CardProduct) => { const shot = shotOf(p.scene); return shot && { "data-second": shot.set ?? shot.src, "data-near": p.near }; };
function Well({ lang, product: p, eager, className, small }: Omit<Props, "variant"> & { className?: string; small?: boolean }) {
  const hasPhoto = !!srcOf(p.photo);
  return (
    <span className={cn("relative block overflow-hidden rounded-r bg-well", className)} data-monogram={!hasPhoto || undefined} {...(!small && second(p))}>
      <Photo photo={p.photo} of={p} alt="" eager={eager} className={cn(small ? "p-[8%]" : "p-[13%]", LIFT)} />
    </span>
  );
}
const from = (lang: Lang, p: CardProduct) => (p.from ? <span className="font-normal">{t(lang, "from")} </span> : null);
const NAME = "line-clamp-2 text-sm leading-snug [@media(hover:hover)]:group-hover/card:underline underline-offset-2";
const BRAND = "text-xs font-semibold text-mute";
function ColourSwatches({ lang, colours, className }: { lang: Lang; colours?: CardProduct["colours"]; className?: string }) {
  if (!colours || colours.length < 2) return null;
  const shown = colours.slice(0, 4);
  const extra = colours.length - shown.length;
  return (
    <span className={cn("inline-flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-mute", className)} data-card-colours>
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        {shown.map((one) => (
          <span
            key={one.variantId}
            className={cn(
              "size-3 shrink-0 rounded-full ring-1",
              one.light ? "ring-line-strong" : "ring-ink/15",
              one.state === "out" && "opacity-40",
              !one.swatch && "bg-well",
            )}
            style={one.swatch ? { backgroundColor: one.swatch } : undefined}
            title={one.label}
          />
        ))}
      </span>
      <span className="truncate">{extra > 0 ? `+${extra} · ` : ""}{t(lang, "coloursCount", { n: colours.length })}</span>
    </span>
  );
}
function Gallery({ lang, product: p, eager }: Omit<Props, "variant">) {
  return (
    <a href={p.href} className="group/card flex h-full flex-col no-underline" data-card="gallery">
      <Well lang={lang} product={p} eager={eager} className="mb-3.5 aspect-square" />
      {p.brand && <span className={cn(BRAND, "mb-1")}>{p.brand}</span>}
      <span className={cn(NAME, "mb-2")} lang={foreign(lang)}>{p.name}</span>
      <ColourSwatches lang={lang} colours={p.colours} className="mb-2" />
      <Price lang={lang} price={p.price} was={p.was} className="mt-auto" />
      {(p.state !== "in" || p.says) && <StockState lang={lang} state={p.state} {...(p.says ? { label: p.says } : {})} className="mt-1.5" />}
    </a>
  );
}
function Framed({ lang, product: p, eager }: Omit<Props, "variant">) {
  const off = offOf(p.price, p.was);
  const saved = off >= 1 ? p.was! - p.price! : 0;
  const hasPhoto = !!srcOf(p.photo);
  return (
    <a href={p.href} className={L.CARD} data-card="framed">
      {off >= 1 && <span data-off className={L.TAG}>{`-${off}%`}</span>}
      <span className={L.PHOTO} data-photo data-monogram={!hasPhoto || undefined} {...second(p)}>
        <Photo photo={p.photo} of={p} alt="" eager={eager} className={cn("p-[13%]", LIFT)} />
      </span>
      <span className={L.BODY}>
        <span className={L.BRAND}>{p.brand}</span>
        <span className={L.NAME} lang={foreign(lang)} data-name>{p.name}</span>
        <ColourSwatches lang={lang} colours={p.colours} className="mt-1" />
        {p.price === null
          ? <p className={L.PRICE} data-price><span className={cn(L.NOW, "text-ink")}>{t(lang, "askPrice")}</span></p>
          : (
            <p className={L.PRICE} data-price>
              <span className="sr-only">{t(lang, "now")}: </span>
              <span className={cn(L.NOW, saved > 0 ? "text-sale" : "text-ink")}>{from(lang, p)}{money(lang, p.price)}</span>
              {saved > 0 && <><span className="sr-only">{t(lang, "was")}: </span><s className={L.WAS}>{money(lang, p.was!)}</s></>}
            </p>
          )}
        <span className={L.SLOT} data-slot>
          {p.state === "in"
              ? <span className={L.STOCK_OK} data-stock>{p.says ?? stateText(lang, p.state)}</span>
              : <span className={cn(L.STOCK, L.STOCK_TEXT[p.state])} data-stock><span aria-hidden="true" className={cn("size-[6px] rounded-full", L.DOT[p.state])} />{p.says ?? stateText(lang, p.state)}</span>}
        </span>
      </span>
    </a>
  );
}
function Row({ lang, product: p, eager }: Omit<Props, "variant">) {
  return (
    <a href={p.href} className="group/card flex min-h-11 items-center gap-4 border-b border-line py-3 no-underline" data-card="row">
      <Well lang={lang} product={p} eager={eager} className="size-20 shrink-0" small />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {p.brand && <span className={BRAND}>{p.brand}</span>}
        <span className={NAME} lang={foreign(lang)}>{p.name}</span>
        <ColourSwatches lang={lang} colours={p.colours} />
        {(p.state !== "in" || p.says) && <StockState lang={lang} state={p.state} {...(p.says ? { label: p.says } : {})} />}
      </span>
      <Price lang={lang} price={p.price} was={p.was} stack className="shrink-0" />
    </a>
  );
}
function Editorial({ lang, product: p, eager }: Omit<Props, "variant">) {
  return (
    <a href={p.href} className="group/card flex h-full flex-col no-underline" data-card="editorial">
      <Well lang={lang} product={p} eager={eager} className="mb-4 aspect-[4/5]" />
      {p.brand && <span className="mb-1.5 text-xs font-semibold text-gold-text">{p.brand}</span>}
      <span className="mb-2 line-clamp-2 font-display text-xl leading-tight" lang={foreign(lang)}>{p.name}</span>
      <ColourSwatches lang={lang} colours={p.colours} className="mb-3" />
      <span className="mt-auto block border-t border-gold pt-2.5">
        <Price lang={lang} price={p.price} was={p.was} />
        {(p.state !== "in" || p.says) && <StockState lang={lang} state={p.state} {...(p.says ? { label: p.says } : {})} className="mt-1" />}
      </span>
    </a>
  );
}
export function ProductCard({ variant, ...props }: Props) {
  switch (variant) {
    case "framed": return <Framed {...props} />;
    case "row": return <Row {...props} />;
    case "editorial": return <Editorial {...props} />;
    case "gallery":
    default: return <Gallery {...props} />;
  }
}
export function cardGridClass(variant: CardVariant): string {
  return variant === "row"
    ? "grid list-none grid-cols-1 md:grid-cols-2 md:gap-x-8"
    : `grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] ${L.GRID_GAP} md:grid-cols-3 xl:grid-cols-(--cards-lg-side)`;
}
