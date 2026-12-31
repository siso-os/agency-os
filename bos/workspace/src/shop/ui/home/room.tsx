// origin: a partner's screen, taken over as code and set on the box. A furnished room whose things can be bought. Every choice is a link with
// the whole room in its address, so it works with no script, can be sent to somebody, and says today's price wherever it is opened.
import { Check, ChevronRight, Lightbulb, Plus, Share } from "lucide-react";
import type { CSSProperties } from "react";
import { srcOf, widthsOf } from "../../lib/images.ts";
import { money, t } from "../../lib/i18n.ts";
import { foreign, href, own, shop, type Lang } from "../../lib/now.ts";
import { productHref } from "../../lib/shell.ts";
import { nextEmpty, roomOf, standing, withOn, writeStand, type Piece, type Room as Stands, type Stood } from "../../room.ts";
import type { Scene } from "../../settings.ts";
import { Photo } from "../product/photo.tsx";
import type { RoomAsk } from "./home-data.ts";
const photoOn = ({ product, variant }: Piece) => product.photos[Math.max(0, variant.photoAt)] ?? null;
const nameOn = ({ product, variant }: Piece) => [product.name, variant.label].filter(Boolean).join(", ");
const vars = (all: Record<`--${string}`, string | number>) => all as CSSProperties;
const ROUND = "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-tint text-brand no-underline hover:brightness-95";

/** The part of a photo the thing fills, standing as wide as the thing is. White falls away in the browser (`#rm-cut`). */
function Shape({ piece, across, ghost }: { piece: Piece; across: number; ghost?: boolean }) {
  const { wide = 0, cut = [0, 0, 100, 100], shape = 1 } = piece.stand, [left, top, w, h] = cut, src = srcOf(photoOn(piece));
  return (
    <span className="rm-shape" style={{ ...vars({ "--w": wide }), aspectRatio: `${w * shape} / ${h}` }} data-ghost={ghost || undefined}>
      <img src={src} srcSet={widthsOf(src)} sizes={`(min-width: 1280px) ${Math.round((wide * 80000) / across / w)}px, ${Math.round((wide * 10000) / across / w)}vw`} alt="" decoding="async" style={{ width: `${10000 / w}%`, left: `${(-100 * left) / w}%`, top: `${(-100 * top) / h}%` }} />
    </span>
  );
}
function Thing({ lang, room, stood, to }: { lang: Lang; room: Stands; stood: Stood; to: string }) {
  const { spot, on, could } = stood, piece = on ?? could[0]!, drawn = piece.stand.wide !== undefined, name = own(spot.name, lang);
  return (
    <li className="rm-spot" data-spot={spot.id} data-stands={on ? `${spot.id}~${on.variant.id}` : undefined} data-on={on ? "" : undefined} data-hangs={spot.hangs || undefined} data-wall={spot.wall || spot.hangs || undefined} data-lies={(spot.wall && (spot.y ?? 100) <= 2) || undefined} data-glows={spot.glows || undefined} data-at={room.at === stood || undefined}
      style={vars({ "--x": spot.x, "--y": spot.y ?? 0 })}>
      <a href={to} data-ask="still" data-again={`spot ${room.scene.id} ${spot.id}`} rel="nofollow" aria-current={room.at === stood ? "true" : undefined} className="rm-thing" aria-label={on ? `${name}: ${nameOn(on)}, ${money(lang, on.variant.price!)}` : `${name}: ${t(lang, "roomEmpty")}`}>
        {drawn && <Shape piece={piece} across={room.scene.across} ghost={!on} />}
        {(!on || !drawn) && <span className="rm-plus rounded-full"><Plus aria-hidden="true" strokeWidth={2.5} className="size-4" /></span>}
      </a>
    </li>
  );
}
/** The filter that makes white fall away. One is enough for a page. */
export const Cut = () => <svg aria-hidden="true" width="0" height="0" className="absolute"><filter id="rm-cut" x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB"><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 -9 -9 -9 26.4 0" /></filter></svg>;

export function Room({ lang, scene, ask, title: H = "h2" }: { lang: Lang; scene: Scene; ask: RoomAsk; title?: "h1" | "h2" }) {
  const room = roomOf(shop().goods, scene, ask.room === scene.id ? ask : {}); if (!room) return null;
  const { spots, at, n, total } = room, of = spots.length, next = nextEmpty(room), vi = foreign(lang), id = `rm-${scene.id}`;
  const link = (on: Record<string, string>, spot = at.spot.id) => `${href(lang)}?room=${scene.id}&stand=${writeStand(on)}&at=${spot}`, now = standing(room);
  return (
    <div className="rm-lit" data-room>
      <Cut />
      <input type="checkbox" id={`${id}-dusk`} className="sr-only" aria-label={t(lang, "roomLight")} />
      <section aria-labelledby={id} data-part={id} className="rm rounded-block bg-card shadow-card">
        <div className="rm-head flex min-h-14 items-center justify-between gap-3 py-2 pl-4 pr-3">
          <div className="min-w-0">
            <H id={id} className="m-0 font-display text-base font-semibold leading-tight text-ink lg:text-xl">{own(scene.title, lang)}</H>
            <p className="m-0 mt-1 flex items-center gap-2 text-[length:var(--text-xs-px)] font-semibold leading-none text-mute">
              <span className="sr-only">{t(lang, "roomCountLong", { n, of })}</span>
              <span aria-hidden="true" className="tabular-nums">{t(lang, "roomCount", { n, of })}</span>
              <span aria-hidden="true" className="flex gap-1">{spots.map((one, i) => <i key={one.spot.id} className={`size-1.5 rounded-full ${i < n ? "bg-brand" : "bg-line-strong"}`} />)}</span>
            </p>
          </div>
          <button type="button" hidden data-share={link(now)} data-done={t(lang, "linkCopied")} aria-label={t(lang, "share")} title={t(lang, "share")} className={ROUND}><Share aria-hidden="true" className="size-5" /></button>
        </div>
        <div className="rm-scene" style={vars({ "--across": scene.across })}>
          {scene.picture ? <span className="rm-photo"><Photo photo={scene.picture} fit="cover" alt="" eager sizes="(min-width: 1024px) 760px, 100vw" /></span> : <><span className="rm-wall" /><span className="rm-floor" /></>}
          <span className="rm-dusk" />
          <ul className="rm-spots" aria-label={own(scene.title, lang)}>
            {spots.map((one) => <Thing key={one.spot.id} lang={lang} room={room} stood={one} to={link(now, one.spot.id)} />)}
          </ul>
          <div className="absolute inset-x-0 top-0 z-30 flex items-center pl-3 pt-2.5">
            <label htmlFor={`${id}-dusk`} title={t(lang, "roomLight")} className="rm-set rm-lamp rounded-full shadow-card"><Lightbulb aria-hidden="true" className="size-4" /></label>
            {(scene.sets?.length ?? 0) > 1 && (
              <ul aria-label={t(lang, "roomSets")} className="m-0 flex min-w-0 flex-1 list-none gap-1.5 overflow-x-auto p-0 px-2 [scrollbar-width:none]" data-rail>
                {scene.sets!.map((one) => <li key={one.id} className="flex shrink-0"><a href={link(one.with)} data-ask="still" data-again={`set ${scene.id} ${one.id}`} rel="nofollow" aria-current={room.set === one.id ? "true" : undefined} className="rm-set rounded-full text-[length:var(--text-xs-px)] font-semibold shadow-card">{own(one.name, lang)}</a></li>)}
              </ul>
            )}
          </div>
        </div>
        <div className="rm-line flex min-h-14 items-center gap-1 px-4">
          {at.on ? (
            <a href={productHref(lang, at.on.product, at.on.variant.id)} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center no-underline">
              <span className="block text-[length:var(--text-sm-px)] font-semibold leading-tight text-ink">{own(at.spot.name, lang)}</span>
              <span className="block truncate text-[length:var(--text-xs-px)] leading-snug text-brand underline underline-offset-2">{t(lang, "roomSee", { name: nameOn(at.on) })}</span>
            </a>
          ) : (
            <span className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
              <span className="block text-[length:var(--text-sm-px)] font-semibold leading-tight text-ink">{own(at.spot.name, lang)}</span>
              <span className="block truncate text-[length:var(--text-xs-px)] leading-snug text-mute">{t(lang, "roomChoose")}</span>
            </span>
          )}
          {at.on && <a href={link(withOn(room, at.spot.id, null))} data-ask="still" data-again={`off ${scene.id}`} rel="nofollow" className="inline-flex min-h-11 shrink-0 items-center px-2 text-[length:var(--text-sm-px)] font-semibold text-ink underline underline-offset-4">{t(lang, "roomOff")}</a>}
          {next && next !== at && <a href={link(now, next.spot.id)} data-ask="still" data-again={`next ${scene.id}`} rel="nofollow" aria-label={t(lang, "roomNext", { spot: own(next.spot.name, lang) })} className={ROUND}><ChevronRight aria-hidden="true" className="size-5" /></a>}
        </div>
        <div className="rm-tray min-w-0">
          <ul className="rm-choices" data-keeps-place={`${id} ${at.spot.id}`}>
            {at.could.map((one) => {
              const on = at.on === one || at.on?.variant.id === one.variant.id;
              return (
                <li key={one.variant.id} className="rm-choice">
                  <a href={link(withOn(room, at.spot.id, on ? null : one.variant.id))} data-ask="still" data-again={`put ${scene.id} ${one.variant.id}`} rel="nofollow" aria-current={on ? "true" : undefined} className="rm-card">
                    <span className="rm-shot"><Photo photo={photoOn(one)} sizes="64px" alt="" />{on && <span className="rm-tick rounded-full"><Check aria-hidden="true" strokeWidth={3} className="size-3.5" /></span>}</span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      {one.product.brand && <span className="truncate text-[length:var(--text-xs-px)] text-mute">{one.product.brand}</span>}
                      <span className="rm-name text-[length:var(--text-xs-px)]" lang={vi}>{nameOn(one)}</span>
                      <span className="text-[length:var(--text-sm-px)] font-bold tabular-nums text-ink">{money(lang, one.variant.price!)}</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
        <form method="post" action={href(lang, "cart")} data-add className="rm-foot flex min-h-16 items-center justify-between gap-3 px-4 pb-3 pt-2">
          {spots.map((one) => one.on && <input key={one.spot.id} type="hidden" name="add" value={one.on.variant.id} />)}
          <p className="m-0 whitespace-nowrap">
            <span className="block text-[length:var(--text-xs-px)] leading-tight text-mute">{n ? t(lang, "roomTotal", { n }) : t(lang, "roomNone")}</span>
            <span className="block text-xl font-bold leading-tight tabular-nums text-ink">{money(lang, total)}</span>
          </p>
          <button type="submit" disabled={!n} data-add-button className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border-0 bg-brand px-5 text-[length:var(--text-sm-px)] font-semibold leading-tight whitespace-nowrap text-on-brand transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:translate-y-px disabled:opacity-50 aria-busy:opacity-70 xl:px-4">{t(lang, "addToCart")}</button>
        </form>
      </section>
    </div>
  );
}
