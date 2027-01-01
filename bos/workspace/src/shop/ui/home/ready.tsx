// origin: siso build. The rooms somebody of the house put together, each as a picture of itself with what all of it comes to. One press opens it large, to
// change what stands in it; another puts all of it into the cart. Nothing here is drawn twice: it is the room of the first page, standing still.
import { ShoppingCart } from "lucide-react";
import { Fragment } from "react";
import { srcOf } from "../../lib/images.ts";
import { money, t } from "../../lib/i18n.ts";
import { foreign, href, type Lang } from "../../lib/now.ts";
import { productHref } from "../../lib/shell.ts";
import { cn } from "../kit/cn.ts";
import { Photo } from "../product/photo.tsx";
import type { ReadyRoom } from "./home-data.ts";
import { StillRoom } from "./room.tsx";

/** So many of its things the large card shows by themselves. */
const SHOWN = 8;

export function WholeRooms({ lang, rooms }: { lang: Lang; rooms: ReadyRoom[] }) {
  if (!rooms.length) return null;
  const big = rooms.length === 5;
  return (
    <section aria-labelledby="h-ready" className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="ready">
      <h2 id="h-ready" className="m-0 mb-3 font-display text-lg font-semibold leading-tight text-ink lg:mb-4 lg:text-2xl">{t(lang, "readyTitle")}</h2>
      <ul className="sh-ready m-0 list-none p-0 [scrollbar-width:none]" data-n={rooms.length} data-rail>
        {rooms.map((one, i) => <WholeRoomCard key={one.key} lang={lang} one={one} large={big && i === 0} />)}
      </ul>
    </section>
  );
}

function WholeRoomCard({ lang, one, large }: { lang: Lang; one: ReadyRoom; large: boolean }) {
  const { room } = one, things = room.spots.flatMap(({ on }) => on ?? []);
  return (
    <li className="sh-ready-card rounded-block bg-card shadow-card" data-large={large || undefined}>
      <StillRoom room={room} seen={large ? 582 : 284} />
      <div className="sh-ready-foot">
        <p className="m-0 min-w-0 flex-1">
          <a href={one.href} rel="nofollow" className="sh-ready-link line-clamp-2 font-display text-base font-semibold leading-snug text-ink no-underline" lang={foreign(lang)}>{one.title}</a>
          <span className="flex flex-wrap items-baseline gap-x-2 text-[length:var(--text-sm-px)] leading-snug text-mute">{t(lang, "basketCount", { n: room.n })} <b className="font-bold tabular-nums text-ink">{money(lang, room.total)}</b></span>
        </p>
        <form method="post" action={href(lang, "cart")} data-add className="relative z-10 flex shrink-0">
          {things.map(({ variant }) => <input key={variant.id} type="hidden" name="add" value={variant.id} />)}
          <button type="submit" data-add-button aria-label={`${one.title}: ${t(lang, "readyAdd", { n: room.n })}`} title={t(lang, "readyAdd", { n: room.n })} className={cn("inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-brand text-[length:var(--text-sm-px)] font-semibold whitespace-nowrap text-on-brand hover:opacity-90", large ? "w-11 lg:w-auto lg:px-5" : "w-11")}>
            <ShoppingCart aria-hidden="true" className="size-5" strokeWidth={1.8} />{large && <span className="hidden lg:inline">{t(lang, "readyAdd", { n: room.n })}</span>}
          </button>
        </form>
      </div>
      {large && (
        <ul className="sh-ready-things m-0 list-none p-0">
          {things.slice(0, SHOWN).map(({ product, variant }) => {
            const photo = product.photos[Math.max(0, variant.photoAt)] ?? null, name = [product.name, variant.label].filter(Boolean).join(", ");
            return <Fragment key={variant.id}>{srcOf(photo) && <li><a href={productHref(lang, product, variant.id)} aria-label={`${name}, ${money(lang, variant.price!)}`} title={name} className="relative z-10 block rounded-control bg-tint p-1"><Photo photo={photo} sizes="64px" alt="" /></a></li>}</Fragment>;
          })}
        </ul>
      )}
    </li>
  );
}
