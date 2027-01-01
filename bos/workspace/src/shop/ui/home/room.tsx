// origin: a partner's screen, taken over as code and set on the box. A furnished room whose things can be bought. Every choice is a link with
// the whole room in its address, so it works with no script, can be sent to somebody, and says today's price wherever it is opened.
import { minorDigits } from "@siso-blocks/bos";
import { Check, ChevronRight, Download, Lightbulb, Maximize2, Plus, Share, ShoppingCart, X } from "lucide-react";
import type { CSSProperties } from "react";
import { normalizeLocaleTag } from "../../../base/kind.ts";
import { formatDate } from "../../../base/words.ts";
import { dayString, gameOf } from "../../game.ts";
import { sizedFor, srcOf, widthsOf } from "../../lib/images.ts";
import { fill, money, t } from "../../lib/i18n.ts";
import { foreign, href, own, shop, shopName, type Lang } from "../../lib/now.ts";
import { roomPicsFor } from "../../lib/scenery.ts";
import { productHref } from "../../lib/shell.ts";
import { lightOf, nextEmpty, roomOf, roomWith, standing, stepsOf, withOn, writeStand, type Piece, type Room as Stands, type Stood } from "../../room.ts";
import type { PictureData } from "../../picture.ts";
import type { Scene } from "../../settings.ts";
import { Photo } from "../product/photo.tsx";
import { CartLink } from "../shell/header-menus.tsx";
import type { Product } from "../../goods.ts";
import { scenesOf, type RoomAsk } from "./home-data.ts";
const photoOn = ({ product, variant }: Piece) => product.photos[Math.max(0, variant.photoAt)] ?? null;
const nameOn = ({ product, variant }: Piece) => [product.name, variant.label].filter(Boolean).join(", ");
/** The same in two: what it is called, and how large it is, which is never cut off half way through a number. */
const calledOn = ({ product, variant }: Piece) => { const said = variant.label.split(" · "), size = said.filter((one) => /\d\s*×\s*\d/.test(one)); return { called: [product.name, said.filter((one) => one && !size.includes(one)).join(" · ")].filter(Boolean).join(", "), size: size.join(" · ") }; };
const vars = (all: Record<`--${string}`, string | number>) => all as CSSProperties;
const ROUND = "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-tint text-brand no-underline hover:brightness-95";

/** How many pixels of a large window the shelf of a room is wide: on the page, and where the room fills the window from edge to edge (`data-wide`). `live.ts` counts on both. */
const ON_PAGE = 800, EDGE_TO_EDGE = 1200;
/** The part of a photo the thing fills, standing as wide as the thing is. White falls away in the browser (`#rm-cut`). */
export function Shape({ piece, across, room, ghost, late }: { piece: Piece; across: number; /** How many pixels the room is wide on a large window. */ room: number; ghost?: boolean; late?: boolean }) {
  const { wide = 0, cut = [0, 0, 100, 100], shape = 1, alone } = piece.stand, [left, top, w, h] = cut, src = srcOf(photoOn(piece)), itself = srcOf(alone);
  if (itself) {
    // The style sheet cuts with the same picture, and takes it in one size only: the small one does on a phone, and wherever the thing stands small.
    const small = sizedFor(itself, 1), large = sizedFor(itself, (wide * room * 0.8) / across);
    return (
      <span className="rm-shape rm-alone" style={{ ...vars({ "--w": wide, "--alone": `url("${small}")`, ...(large !== small ? { "--alone-l": `url("${large}")` } : {}) }), aspectRatio: shape }} data-ghost={ghost || undefined}>
        {!ghost && <img loading={late ? "lazy" : undefined} src={itself} srcSet={widthsOf(itself)} sizes={`(min-width: 1280px) ${Math.round((wide * room) / across)}px, ${Math.round((wide * 125) / across)}vw`} alt="" decoding="async" />}
      </span>
    );
  }
  return (
    <span className="rm-shape" style={{ ...vars({ "--w": wide }), aspectRatio: `${w * shape} / ${h}` }} data-ghost={ghost || undefined}>
      <img src={src} srcSet={widthsOf(src)} sizes={`(min-width: 1280px) ${Math.round((wide * room * 100) / across / w)}px, ${Math.round((wide * 10000) / across / w)}vw`} alt="" decoding="async" style={{ width: `${10000 / w}%`, left: `${(-100 * left) / w}%`, top: `${(-100 * top) / h}%` }} />
    </span>
  );
}
/** `plain`: a link to another page, not a choice in this room. `step`: with how much around it this one comes in. */
function Thing({ lang, room, stood, to, plain, step, wide, late }: { lang: Lang; room: Stands; stood: Stood; to: string; plain?: boolean; step?: number; wide?: boolean; late?: boolean }) {
  const { spot, on, could } = stood, piece = on ?? could[0]!, drawn = piece.stand.wide !== undefined, name = own(spot.name, lang);
  return (
    <li className="rm-spot" data-spot={spot.id} data-stands={on ? `${spot.id}~${on.variant.id}` : undefined} data-on={on ? "" : undefined} data-hangs={spot.hangs || undefined} data-wall={spot.wall || spot.hangs || undefined} data-lies={(spot.wall && (spot.y ?? 100) <= 2) || undefined} data-glows={spot.glows || undefined} data-at={room.at === stood || undefined} data-from={step || undefined}
      style={vars({ "--x": spot.x, "--xs": spot.xSmall ?? spot.x, "--y": spot.y ?? 0 })}>
      <a href={to} {...(plain ? {} : { "data-ask": "still", "data-again": `spot ${room.scene.id} ${spot.id}`, rel: "nofollow" })} aria-current={room.at === stood ? "true" : undefined} className="rm-thing" aria-label={on ? `${name}: ${nameOn(on)}, ${money(lang, on.variant.price!)}` : `${name}: ${t(lang, "roomEmpty")}`}>
        {drawn && <Shape piece={piece} across={room.scene.across} room={wide ? EDGE_TO_EDGE : ON_PAGE} ghost={!on} late={late} />}
        {on && spot.steams && <span aria-hidden="true" className="rm-steam"><i /><i /><i /></span>}
        {(!on || !drawn) && <span className="rm-plus rounded-full"><Plus aria-hidden="true" strokeWidth={2.5} className="size-4" /></span>}
      </a>
    </li>
  );
}
/** What stands behind the things: the photos of the room in each light, or a wall and a floor in the colours of the house. `late`: only once it comes near. */
export function Walls({ pics, late, wide }: { pics: ReturnType<typeof roomPicsFor>; late?: boolean; wide?: boolean }) {
  if (!pics) return <><span className="rm-wall" /><span className="rm-floor" /></>;
  const sizes = `${wide ? "(min-width: 1280px) 100vw, " : ""}(min-width: 1024px) 760px, 100vw`;
  return (
    <>
      <span className="rm-photo rm-photo-day">
        {typeof pics.day === "string"
          ? <Photo photo={pics.day} fit="cover" alt="" eager={!late} sizes={sizes} />
          : <img src={pics.day.src} srcSet={pics.day.srcSet} sizes={sizes} width={pics.day.width} height={pics.day.height} alt="" {...(late ? { loading: "lazy", decoding: "async" } : { loading: "eager", decoding: "sync", fetchPriority: "high" })} className="size-full object-cover" />}
      </span>
      {pics.evening && (
        <span className="rm-photo rm-photo-evening">
          {typeof pics.evening === "string"
            ? <Photo photo={pics.evening} fit="cover" alt="" sizes={sizes} />
            : <img src={pics.evening.src} srcSet={pics.evening.srcSet} sizes={sizes} width={pics.evening.width} height={pics.evening.height} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
        </span>
      )}
      {pics.night && <span className="rm-photo rm-photo-night"><Photo photo={pics.night} fit="cover" alt="" sizes={sizes} /></span>}
    </>
  );
}
/** Makes the white round a product's photo fall away. The rim of such a photo is half product, half white, and on a photographed room that half shines as a
 *  white line: so the rim takes the darkest colour beside it (`dark`), and the photo itself begins a little further in (`core`). What is plainly dark is the thing
 *  itself and always stays (`sure`): the thin legs of a table, a lamp's pole. One is enough for a page. */
export const Cut = () => (
  <svg aria-hidden="true" width="0" height="0" className="absolute">
    <filter id="rm-cut" x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
      <feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 -9 -9 -9 26.4 0" result="cut" />
      <feMorphology in="SourceGraphic" operator="erode" radius="1.5" result="dark" />
      <feGaussianBlur in="cut" stdDeviation="0.8" result="near" />
      <feComponentTransfer in="near" result="edge"><feFuncA type="linear" slope="2" intercept="-0.95" /></feComponentTransfer>
      <feComposite in="dark" in2="edge" operator="in" result="rim" />
      <feGaussianBlur in="cut" stdDeviation="1.4" result="far" />
      <feComponentTransfer in="far" result="core"><feFuncA type="linear" slope="4" intercept="-3" /></feComponentTransfer>
      <feComposite in="SourceGraphic" in2="core" operator="in" result="body" />
      <feColorMatrix in="SourceGraphic" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 -4 -4 -4 8.4 0" result="sure" />
      <feMerge><feMergeNode in="rim" /><feMergeNode in="body" /><feMergeNode in="sure" /></feMerge>
    </filter>
  </svg>
);

/** `wide`: on a large window it fills the page from edge to edge, with its list as a card on top of it. Only a room with a photo can. */
export function Room({ lang, scene, ask, wide, late, title: H = "h2" }: { lang: Lang; scene: Scene; ask: RoomAsk; wide?: boolean; /** Further down the page: its pictures wait until it comes near. */ late?: boolean; title?: "h1" | "h2" }) {
  const ctx = shop(), room = roomOf(ctx.goods, scene, ask.room === scene.id ? ask : {}); if (!room) return null;
  const { spots, at, n, total } = room, of = spots.length, next = nextEmpty(room), vi = foreign(lang), id = `rm-${scene.id}`;
  const link = (on: Record<string, string>, spot = at.spot.id) => `${href(lang)}?room=${scene.id}&stand=${writeStand(on)}&at=${spot}`, now = standing(room);
  const pics = roomPicsFor(scene), hasEvening = !!pics?.evening;
  // A room with a night of its own goes from morning to evening as it fills; the switch then turns it round.
  const light = pics?.night ? lightOf(n, of) : null;
  const game = gameOf(room, ctx.house.currency, dayString(ctx.now, ctx.zone));
  const sumText = game ? money(lang, game.sum) : "";
  const customTitle = game && scene.game?.title ? fill(own(scene.game.title, lang), { sum: sumText }) : "";
  const gameTitle = game ? customTitle || t(lang, "gameTitle", { sum: sumText }) : "";
  const gamePayload = game ? JSON.stringify({
    id, scene: scene.id, title: gameTitle, cart: href(lang, "cart"), room: href(lang),
    sum: game.sum, sumText, worktop: !!scene.worktop, across: scene.across, acrossSmall: scene.acrossSmall ?? scene.across,
    locale: normalizeLocaleTag(lang), currency: ctx.house.currency, digits: minorDigits(ctx.house.currency),
    spots: game.spots.map(({ spot, items }) => ({
      id: spot.id, name: own(spot.name, lang), x: spot.x, xSmall: spot.xSmall ?? spot.x, y: spot.y ?? 0,
      hangs: !!spot.hangs, wall: !!(spot.wall || spot.hangs), glows: !!spot.glows, steams: !!spot.steams,
      items: items.map((piece) => {
        const img = srcOf(photoOn(piece)), alone = srcOf(piece.stand.alone);
        return {
          id: piece.variant.id, name: nameOn(piece).split(" · ")[0]!, brand: piece.product.brand ?? "", price: piece.variant.price!,
          img, srcSet: widthsOf(img) ?? "", sizes: "64px", wide: piece.stand.wide ?? 0,
          shape: piece.stand.shape ?? 1, alone, cut: piece.stand.cut ?? [0, 0, 100, 100],
        };
      }),
    })),
    words: {
      pill: gameTitle, title: gameTitle, how: t(lang, "gameHow"), length: t(lang, "gameLength"),
      start: t(lang, "gameStart"), later: t(lang, "gameLater"), leave: t(lang, "gameLeave"),
      step: t(lang, "gameStep"), pick: t(lang, "gamePick"), hidden: t(lang, "gameHidden"),
      of: t(lang, "gameOf"), over: t(lang, "gameOver"), change: t(lang, "gameChange"),
      help: t(lang, "gameHelp"), fits: t(lang, "gameFits"), exact: t(lang, "gameExact"),
      add: t(lang, "gameAdd"), keep: t(lang, "gameKeep"), again: t(lang, "gameAgain"),
      put: t(lang, "gamePut"), kept: t(lang, "gameKept"), back: t(lang, "gameBack"), close: t(lang, "close"),
    },
  }).replace(/</g, "\\u003c") : "";
  const picSrc = (pic: string | { src: string } | undefined) => (pic ? (typeof pic === "string" ? srcOf(pic) : srcOf(pic.src)) ?? null : null);
  const logo = shop().house.logo;
  const saveData: PictureData = {
    id: scene.id,
    title: own(scene.title, lang),
    shop: shopName(),
    logo: logo?.day ?? logo?.url ?? null,
    logoWide: logo?.wide,
    across: scene.across,
    worktop: !!scene.worktop,
    lang,
    total: money(lang, total),
    totalLabel: n ? t(lang, "roomTotal", { n }) : t(lang, "roomNone"),
    countLabel: t(lang, "roomCount", { n, of }),
    emptyLabel: t(lang, "roomEmpty"),
    dateLabel: t(lang, "roomSavedOn", { date: formatDate(ctx.now, lang, { timeZone: ctx.zone, day: "numeric", month: "long", year: "numeric" }) }),
    items: spots.flatMap((one) => {
      if (!one.on) return [];
      const itself = srcOf(one.on.stand.alone), raw = itself ?? srcOf(photoOn(one.on)) ?? null;
      return [{
        id: one.spot.id,
        name: nameOn(one.on),
        brand: one.on.product.brand,
        price: money(lang, one.on.variant.price!),
        x: one.spot.x,
        y: one.spot.y ?? 0,
        hangs: !!one.spot.hangs,
        wall: !!(one.spot.wall || one.spot.hangs),
        glows: !!one.spot.glows,
        wide: one.on.stand.wide ?? 0,
        shape: one.on.stand.shape ?? 1,
        cut: one.on.stand.cut,
        alone: !!itself,
        src: raw,
      }];
    }),
    wall: pics ? { day: picSrc(pics.day), evening: picSrc(pics.evening), night: picSrc(pics.night) } : undefined,
  };
  return (
    <div className="rm-lit" data-room data-wide={(wide && pics) ? "" : undefined} data-follows={light ? "" : undefined} data-photo={pics ? "" : undefined} data-has-evening={hasEvening || undefined}>
      <input type="checkbox" id={`${id}-dusk`} className="sr-only" aria-label={t(lang, "roomLight")} />
      <section aria-labelledby={id} data-part={id} className="rm rounded-block bg-card shadow-card" {...(light ? { "data-glides": "--evening --night", "data-late": light.night >= 0.5 ? "" : undefined, style: vars({ "--evening": light.evening, "--night": light.night }) } : {})}>
        {wide && <span aria-hidden="true" className="rm-ground rounded-card bg-card shadow-pop" />}
        <div className="rm-head flex min-h-14 items-center justify-between gap-3 py-2 pl-4 pr-3">
          <div className="min-w-0">
            <H id={id} className="m-0 font-display text-base font-semibold leading-tight text-ink lg:text-xl">{own(scene.title, lang)}</H>
            <p data-count className="m-0 mt-1 flex items-center gap-2 text-[length:var(--text-xs-px)] font-semibold leading-none text-mute">
              <span className="sr-only">{t(lang, "roomCountLong", { n, of })}</span>
              <span aria-hidden="true" className="tabular-nums">{t(lang, "roomCount", { n, of })}</span>
              <span aria-hidden="true" className="flex gap-1">{spots.map((one, i) => <i key={one.spot.id} className={`size-1.5 rounded-full ${i < n ? "bg-brand" : "bg-line-strong"}`} />)}</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" hidden data-save={JSON.stringify(saveData)} data-done={t(lang, "roomSaved")} data-fail={t(lang, "roomSaveFailed")} aria-label={t(lang, "roomSave")} title={t(lang, "roomSave")} className={ROUND}><Download aria-hidden="true" className="size-5" /></button>
            <button type="button" hidden data-share={link(now)} data-done={t(lang, "linkCopied")} aria-label={t(lang, "share")} title={t(lang, "share")} className={ROUND}><Share aria-hidden="true" className="size-5" /></button>
            <button type="button" hidden data-room-shrink aria-label={t(lang, "roomBack")} title={t(lang, "roomBack")} className={ROUND}><X aria-hidden="true" className="size-5" /></button>
          </div>
        </div>
        <div className="rm-scene" style={vars({ "--across": scene.across, "--across-s": scene.acrossSmall ?? scene.across })}>
          <Walls pics={pics} wide={wide} late={late} />
          <span className="rm-dusk" />
          <ul className="rm-spots" aria-label={own(scene.title, lang)} data-worktop={scene.worktop} data-full={n === of ? "" : undefined}>
            {spots.map((one) => <Thing key={one.spot.id} lang={lang} room={room} stood={one} to={link(now, one.spot.id)} wide={wide} late={late} />)}
          </ul>
          <button type="button" hidden data-room-grow className="rm-set rm-grow rounded-full text-[length:var(--text-xs-px)] font-semibold shadow-card"><Maximize2 aria-hidden="true" className="size-4" />{t(lang, "roomWhole")}</button>
          <div className="rm-top absolute inset-x-0 top-0 z-30 flex items-center pl-3 pt-2.5">
            <label htmlFor={`${id}-dusk`} title={t(lang, "roomLight")} className="rm-set rm-lamp rounded-full shadow-card"><Lightbulb aria-hidden="true" className="size-4" /></label>
            {(room.sets.length > 1 || game) && (
              <ul aria-label={t(lang, "roomSets")} className="m-0 flex min-w-0 flex-1 list-none gap-1.5 overflow-x-auto p-0 px-2 [scrollbar-width:none]" data-rail>
                {game && <li className="flex shrink-0"><button type="button" hidden data-game-open={id} className="rm-set rm-game-btn rounded-full text-[length:var(--text-xs-px)] font-semibold shadow-card">{gameTitle}</button></li>}
                {room.sets.length > 1 && room.sets.map((one) => <li key={one.id} className="flex shrink-0"><a href={link(one.with)} data-ask="still" data-again={`set ${scene.id} ${one.id}`} rel="nofollow" aria-current={room.set === one.id ? "true" : undefined} className="rm-set rounded-full text-[length:var(--text-xs-px)] font-semibold shadow-card">{own(one.name, lang)}</a></li>)}
              </ul>
            )}
            <span className="rm-cart"><CartLink data={{ lang, cartHref: href(lang, "cart") }} always /></span>
          </div>
        </div>
        <div className="rm-line flex min-h-14 items-center gap-1 px-4">
          {at.on ? (
            <a href={productHref(lang, at.on.product, at.on.variant.id)} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center no-underline">
              <span className="block text-[length:var(--text-sm-px)] font-semibold leading-tight text-ink">{own(at.spot.name, lang)}</span>
              <span className="block truncate text-[length:var(--text-xs-px)] leading-snug text-brand underline underline-offset-2">{t(lang, "roomSee", { name: calledOn(at.on).called })}</span>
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
                      <span className="rm-name text-[length:var(--text-xs-px)]" lang={vi}>{calledOn(one).called}</span>
                      {calledOn(one).size && <span className="rm-size whitespace-nowrap text-[length:var(--text-xs-px)] leading-snug text-mute">{calledOn(one).size}</span>}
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
        {game && <script type="application/json" data-game-data={id} dangerouslySetInnerHTML={{ __html: gamePayload }} />}
      </section>
    </div>
  );
}

/** A room to look at and not to press: small, whole, and in the light it has with so many things in it. Whoever draws it says in words what stands there. */
export function StillRoom({ room, seen }: { room: Stands; /** How many pixels of a large window it is wide. */ seen: number }) {
  const { scene } = room, pics = roomPicsFor(scene), light = pics?.night ? lightOf(room.n, room.spots.length) : null;
  return (
    <span aria-hidden="true" className="rm-lit rm-still" data-photo={pics ? "" : undefined} data-follows={light ? "" : undefined} style={vars({ "--across": scene.across, "--across-s": scene.across, ...(light ? { "--evening": light.evening, "--night": light.night } : {}) })}>
      <span className="rm-scene">
        <Walls pics={pics} late />
        <span className="rm-spots" data-worktop={scene.worktop}>
          {room.spots.map(({ spot, on }) => on && on.stand.wide !== undefined && (
            <span key={spot.id} className="rm-spot" data-on="" data-hangs={spot.hangs || undefined} data-wall={spot.wall || spot.hangs || undefined} data-lies={(spot.wall && (spot.y ?? 100) <= 2) || undefined} style={vars({ "--x": spot.x, "--xs": spot.x, "--y": spot.y ?? 0 })}>
              <span className="rm-thing"><Shape piece={on} across={scene.across} room={seen} late /></span>
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
/** One thing in the room it belongs in: how big it is and how it looks, before it is bought. Beside it stands as much as somebody chooses, the thing by itself,
 *  with two more or the whole room, and one press puts all of that into the cart. What is chosen shows in the picture without a script: every step is drawn, and
 *  the style sheet hides what the choice leaves out. Where the option of the page has no picture of its own in the room there is nothing to choose: it would be another one that is bought. */
export function InRoom({ lang, product, row }: { lang: Lang; product: Product; row?: string }) {
  const found = roomWith(shop().goods, scenesOf(), product, row); if (!found) return null;
  const { room, spot } = found, { scene } = room, pics = roomPicsFor(scene), stood = room.spots.find((one) => one.spot.id === spot.id)!, all = stepsOf(room, spot), steps = stood.on!.variant.id === row && all.length > 1 ? all : [];
  const to = `${href(lang)}?room=${scene.id}&stand=${writeStand(standing(room))}&at=${spot.id}#rm-${scene.id}`, { wide = 0, cut = [0, 0, 100, 100], shape = 1, alone } = stood.on!.stand, tall = alone ? wide / shape : (wide * cut[3]) / (cut[2] * shape);
  const first = Math.min(1, steps.length - 1), from = (stand: Stood) => Math.max(0, steps.findIndex((step) => step.some((one) => one.variant.id === stand.on!.variant.id)));
  const light = pics?.night ? (steps.length ? steps.map((step) => step.length) : [room.n]).map((n) => lightOf(n, room.spots.length)) : null;
  return (
    <section data-section="in-room" data-part="in-room" data-steps={steps.length || undefined} aria-labelledby="h-in-room" className="overflow-hidden rounded-card bg-card shadow-card">
      <div className="rm-lit" data-follows={light ? "" : undefined} data-photo={pics ? "" : undefined}>
        <div className="rm rm-near" data-from-top={spot.hangs || undefined} style={vars({ "--eye": spot.x, "--up": spot.hangs ? 0 : spot.y ?? 0, "--tall": Math.round(tall), ...Object.fromEntries((light ?? []).flatMap((one, i) => [[`--evening-${i}`, one.evening], [`--night-${i}`, one.night]])) })}>
          <div className="rm-scene" style={vars({ "--across": scene.across, "--across-s": scene.acrossSmall ?? scene.across })}>
            <Walls pics={pics} late />
            <ul className="rm-spots" aria-label={own(scene.title, lang)} data-worktop={scene.worktop}>
              {room.spots.filter((one) => one.on).map((one) => <Thing key={one.spot.id} lang={lang} room={{ ...room, at: stood }} stood={one} to={one === stood ? to : productHref(lang, one.on!.product, one.on!.variant.id)} plain step={from(one)} />)}
            </ul>
          </div>
        </div>
      </div>
      <div className="grid gap-3 px-4 py-3 md:gap-4 md:px-5 md:py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="h-in-room" className="m-0 font-display text-base font-semibold leading-tight text-ink lg:text-lg">{own(scene.title, lang)}</h2>
            <p className="m-0 mt-1 text-[length:var(--text-xs-px)] text-mute">{t(lang, "roomTrue")}</p>
          </div>
          <a href={to} className="inline-flex min-h-11 shrink-0 items-center rounded-control bg-tint px-4 text-sm font-semibold text-brand no-underline hover:brightness-95">{t(lang, "roomTry")}</a>
        </div>
        {steps.length > 0 && (
          <>
            <fieldset className="rm-steps m-0 grid min-w-0 gap-2 border-0 p-0" data-long={steps.some((step) => money(lang, sumOf(step)).length > 8) || undefined}>
              <legend className="sr-only">{t(lang, "stepsTitle")}</legend>
              {steps.map((step, i) => (
                <label key={step.length} className="rm-step">
                  <input type="radio" name="in-room" value={i} defaultChecked={i === first} data-much={i} data-all={step.length > 3 || undefined} />
                  <span>{step.length === 1 ? t(lang, "stepOne") : step.length > 3 ? t(lang, "stepAll") : t(lang, "stepMore", { n: step.length - 1 })}</span>
                  <b>{money(lang, sumOf(step))}</b>
                </label>
              ))}
            </fieldset>
            {steps.map((step, i) => (
              <form key={step.length} method="post" action={href(lang, "cart")} data-add data-of={i} className="rm-take">
                {step.map(({ variant }) => <input key={variant.id} type="hidden" name="add" value={variant.id} />)}
                <button type="submit" data-add-button className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-control border-0 bg-brand px-5 text-sm font-semibold text-on-brand hover:opacity-90 active:translate-y-px aria-busy:opacity-70">
                  <ShoppingCart aria-hidden="true" className="size-5" strokeWidth={1.8} />{step.length > 1 ? t(lang, "readyAdd", { n: step.length }) : t(lang, "addToCart")}
                </button>
              </form>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
const sumOf = (step: readonly Piece[]) => step.reduce((sum, { variant }) => sum + variant.price!, 0);
