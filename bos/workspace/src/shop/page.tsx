// origin: siso build. One page of the shop as text: which page an address means, what stands on it, and the paper round it. The server calls
// this for every visit, so what stands here is what the store says at that moment. Nothing is read from a file and nothing is fetched.
import { minorDigits, wornTag } from "@siso-blocks/bos";
import type { Box } from "../base/box.ts";
import type { Order } from "../base/model.ts";
import { dueNow, type DueNow } from "../order-rules/api.ts";
import { tillOf, type Pot } from "../order-rules/pay.ts";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server.edge";
import { countOf } from "./lib/cart.ts";
import { t } from "./lib/i18n.ts";
import { href, own, shop, shopName, type Lang } from "./lib/now.ts";
import { matchBrands, matchShelves, search, readAsk } from "./list.ts";
import { crumbsLd, ldTag, leafLd, lineOf, listLd, productLd, siteLd, storeLd } from "./lib/seo.ts";
import { stageOf, wideRoomFor } from "./lib/scenery.ts";
import { srcOf } from "./lib/images.ts";
import { BrandTile } from "./ui/shell/brand-tile.tsx";
import { oldPath } from "./move.ts";
import { brandsIn, groupHref, inGroup, photoOf, productHref, shellData, toCard, type ShellData } from "./lib/shell.ts";
import { CartPage, type Told } from "./ui/cart/cart-page.tsx";
import { AddedMoment } from "./ui/cart/added-moment.tsx";
import { CheckoutPage, type CheckoutView } from "./ui/checkout/checkout-page.tsx";
import { OrderPage } from "./ui/order/order-page.tsx";
import { brandSheet, frontOf, shopOf } from "../shop-brand/page.tsx";
import { CountHere, Framed, modeOf, worn } from "../shop-brand/wear.tsx";
import { CategoryHead } from "./ui/category/category-head.tsx";
import { ChooseByPanel } from "./ui/category/choose-by-panel.tsx";
import { RoomHead } from "./ui/category/room-head.tsx";
import { linedUp } from "./lineup.ts";
import { CategoryGrid } from "./ui/category/category-page.tsx";
import { CategoryTools } from "./ui/category/filter-panel.tsx";
import { chooseBy, listView } from "./ui/category/list-data.ts";
import { HomePage, OneRoom } from "./ui/home/home-page.tsx";
import { heroOf, partsOf, scenesOf } from "./ui/home/home-data.ts";
import { Footer } from "./ui/footer/footer.tsx";
import { productView } from "./ui/product-page/product-data.ts";
import { ProductPage } from "./ui/product-page/product-page.tsx";
import { Held } from "./ui/product-page/sections/buy.tsx";
import { SearchBox, Suggestions } from "./ui/search/search-box.tsx";
import { SearchPage } from "./ui/search/search-page.tsx";
import { Breadcrumbs } from "./ui/shell/breadcrumbs.tsx";
import { FloatContact } from "./ui/shell/float-contact.tsx";
import { BasketPanel, CountPart } from "./ui/shell/header-menus.tsx";
import { GLAZE_FILTER_INNER } from "@siso-blocks/bos/marks/shop";
import { Cut } from "./ui/home/room.tsx";
import { Header, HeaderEnclosed } from "./ui/shell/header.tsx";
import { pageId } from "./found.ts";
import { leafPath, saidIn, shotsIn } from "../found/leaf.ts";
import { GiftPage } from "./ui/gift.tsx";
import { giftWords } from "./gift.ts";
import { AskPage } from "./ui/ask/ask-page.tsx";
import { CounterSheet } from "./ui/ask/counter.tsx";
import { answer, tries } from "./ask/answer.ts";
import { isKnow, knowHref, knownOf } from "./lib/know.ts";
import { KnowPage } from "./ui/know/know-page.tsx";
import { ASK } from "./ask/words.ts";
import { ReadPage } from "./ui/read/read-page.tsx";

/** What a page is: its words for the bar of the browser and for search engines, and what it draws. */
export interface Sheet {
  status: number; title: string; about?: string; /** Its one true address, without the server. */ path: string; main: (shell: ShellData) => ReactNode
  /** Nothing but the way to the end: no menus, no search. */ bare?: boolean; /** It has a buying bar of its own at the foot of a phone. */ bar?: boolean; at?: "home" | "menu" | null; current?: string | null
  /** No strip at the foot of a phone. */ alone?: boolean
  /** It draws its own frame, in clothes of its own (`brand/`). */ whole?: boolean
  /** The one part of it somebody changes something in, when the script asks for no more than that. */ piece?: (shell: ShellData) => ReactNode
  ld?: Record<string, unknown>[]; /** Search engines leave it out. */ hidden?: boolean; asked?: string; /** The picture that stands for it. */ cover?: string; /** The one that goes along when it is shared: with words on it. */ share?: string | undefined
  cart?: true; gift?: true;
  /** It is written in Docs, and wears the clothes of that too. */ prose?: boolean
}
export type Turned = { to: string; status: 301 | 303 };
export const isTurn = (one: Sheet | Turned): one is Turned => "to" in one;
const text = (node: ReactNode) => renderToStaticMarkup(node);

/** Which page an address means. `parts` is what follows the language. */
export function sheetFor(lang: Lang, parts: string[], q: URLSearchParams, at: string): Sheet | Turned {
  const sheet = sheetOf(lang, parts, q, at), { found, goods } = shop(), id = pageId(parts, goods, found), said = id ? found?.headings.get(id) : undefined;
  if (isTurn(sheet)) return sheet;
  if (sheet.status === 404 && shop().set.redirects) {
    const from = "/" + parts.map(encodeURIComponent).join("/"), map = shop().set.redirects!;
    const target = Object.hasOwn(map, from) ? map[from] : undefined;
    if (typeof target === "string" && /^\/(products|collections|read)\/|^\/(brands|search)(\?|$)/.test(target)) {
      const [path, query] = target.split("?");
      if (path && oldPath(path) === path && !Object.hasOwn(map, path) && !/[\r\n#]/.test(target)) {
        const next = sheetOf(lang, path.slice(1).split("/").map(decodeURIComponent), new URLSearchParams(query), at);
        if (!isTurn(next) && next.status === 200) return { to: href(lang, target.slice(1)), status: 301 };
      }
    }
  }
  if (id && sheet.status === 200 && !sheet.hidden && !frontOf()) sheet.share = shop().card?.(lang, id);
  if (!said) return sheet;
  // What search engines are told where that is not what the page is called.
  return { ...sheet, title: said.title?.[lang]?.trim() || sheet.title, about: said.about?.[lang]?.trim() || sheet.about };
}
function sheetOf(lang: Lang, parts: string[], q: URLSearchParams, at: string): Sheet | Turned {
  const { goods } = shop(), [what, , id = ""] = parts, brand = brandSheet(lang, parts, q, at);
  if (brand) return brand;
  if (!parts.length) {
    const ask = { room: q.get("room"), stand: q.get("stand"), at: q.get("at") }, { set } = shop();
    return { status: 200, title: own(set.tagline, lang) || heroOf(lang).title, about: own(set.line, lang) || shop().house.line, path: href(lang), at: "home", cover: set.cover ?? photoOf(goods.products) ?? undefined, ld: [siteLd(at, lang)], main: (shell) => <HomePage shell={shell} ask={ask} />, ...(ask.room ? { piece: (shell: ShellData) => <OneRoom shell={shell} ask={ask} /> } : {}) };
  }
  if (what === "products" && parts.length === 3) {
    const next = goods.led.get(id), led = next === undefined ? undefined : goods.of.get(next);
    if (led && !goods.of.has(id)) return { to: productHref(lang, led, next), status: 301 };
    const p = goods.of.get(id) ?? goods.byId.get(id), asked = q.get("v") ?? (p && p.id !== id ? id : null);
    if (p && parts[1] !== p.slug) return { to: productHref(lang, p, asked ?? undefined), status: 301 };
    if (p) return { status: 200, title: p.name, about: lineOf(p.words) || p.name, path: productHref(lang, p), cover: p.photos[0], bar: p.variants.some((one) => one.price !== null && one.state !== "out"), current: p.group, ld: [productLd(at, lang, p), crumbsLd(at, productView(lang, p, shellData(lang)).crumbs)], main: (shell) => <ProductPage view={productView(lang, p, shell, asked, q.get("back"))} /> };
  }
  if (what === "collections" && (parts.length === 3 || (parts.length === 2 && parts[1] === "all"))) {
    const group = parts.length === 3 ? goods.groupBy.get(id) : undefined, all = parts.length === 3 ? inGroup(group) : goods.products, here = group ? groupHref(lang, group) : href(lang, "collections/all");
    if (group && parts[1] !== group.slug) return { to: `${here}${q.size ? `?${q}` : ""}`, status: 301 };
    if (group || (parts.length === 2 && all.length)) {
      const over = group?.parent ? goods.groupBy.get(group.parent) : undefined, ask = readAsk(q), view = listView(lang, all, { ...ask, q: "" }, here, { byGroup: !group }), title = group?.name ?? t(lang, "allProducts");
      const crumbs = [{ name: t(lang, "home"), href: href(lang) }, ...(over ? [{ name: over.name, href: groupHref(lang, over) }] : []), { name: title, href: here }];
      const brands = view.brands.slice(0, 5).map((one) => one.label).join(", ");
      return { status: 200, title, about: [`${title}: ${t(lang, "items", { n: all.length })}`, brands].filter(Boolean).join(". "), path: here, current: over?.id ?? group?.id ?? null, at: "menu", cover: photoOf(all) ?? undefined, ld: [crumbsLd(at, crumbs), listLd(at, lang, title, here, all)],
        main: (shell) => {
          const trail = <Breadcrumbs lang={lang} crumbs={crumbs.map((one, i) => (i === crumbs.length - 1 ? { ...one, href: "" } : one))} />, set = shop().set, choose = chooseBy(lang, group);
          const mine = group && (set.lineups?.[group.id] ?? set.lineups?.[group.slug]), said = mine ?? (over && (set.lineups?.[over.id] ?? set.lineups?.[over.slug])), lined = group ? linedUp(goods, group, said, scenesOf(), !mine && !!over) : null;
          return <>
            {lined ? <><RoomHead view={view} all={all} title={title} own lined={lined} room={wideRoomFor(title, said, lined.scene)} crumbs={trail} />{choose && <div className="wrap"><ChooseByPanel lang={lang} choose={choose} /></div>}</>
              : <>{trail}<CategoryHead view={view} all={all} title={title} own={!!group} choose={choose} shell={shell} stage={stageOf(group ?? { id: "", slug: "", name: title }, over, set.stagePictures)} /></>}
            {all.length > 1 ? <CategoryTools view={view}><CategoryGrid view={view} card={shell.card} /></CategoryTools> : <CategoryGrid view={view} card={shell.card} />}
          </>;
        } };
    }
  }
  if (what === "brands" && parts.length === 1) {
    const brands = brandsIn(goods.products);
    if (brands.length) return { status: 200, title: t(lang, "brands"), path: href(lang, "brands"), main: () =>
      <section className="wrap py-8"><h1 className="mb-4 font-display text-xl lg:text-3xl">{t(lang, "brands")}</h1>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{brands.map(({ name }) =>
          <BrandTile key={name} name={name} href={href(lang, "collections/all") + "?brand=" + encodeURIComponent(name)} className="h-[56px] lg:h-[64px]" />)}</div>
      </section> };
  }
  if (what === "search" && parts.length === 1) {
    const ask = readAsk(q), result = search(goods, ask.q, lang, shop().set.searchWords, minorDigits(shop().house.currency)), view = listView(lang, result.items, ask, href(lang, "search"), { byGroup: true });
    return { status: 200, title: ask.q ? t(lang, "results", { q: ask.q, n: view.all }) : t(lang, "search"), path: href(lang, "search"), hidden: true, at: "menu", asked: ask.q, main: (shell) => <><Breadcrumbs lang={lang} crumbs={[{ name: t(lang, "home"), href: href(lang) }, { name: t(lang, "search"), href: "" }]} /><SearchPage searchedAs={result.searchedAs} view={view} shell={shell} /></> };
  }
  if (what === "quote" && parts.length === 1 && shop().set.giftQuotes) {
    return { status: 200, title: giftWords[lang].title, path: href(lang, "quote"), gift: true, hidden: true, main: shell => <GiftPage lang={lang} shell={shell} query={q} /> };
  }
  if (what === "ask" && parts.length === 1 && shop().set.ask) {
    const of = goods.of.get(q.get("of") ?? "") ?? goods.byId.get(q.get("of") ?? ""), said = q.get("sent"), sent = said === "yes" || said === "reach" ? said : null, view = { reply: answer(lang, q.get("q") ?? "", of), of, tries: tries(lang, of), sent } as const;
    return { status: 200, title: ASK[lang].title, path: href(lang, "ask"), hidden: true, alone: true, main: (shell) => <AskPage lang={lang} view={view} shell={shell} /> };
  }
  const known = isKnow(parts) ? knownOf(lang) : [];
  if (known.length) return { status: 200, title: t(lang, "knowTitle"), about: t(lang, "knowLine"), path: knowHref(lang), main: () => <><Breadcrumbs lang={lang} crumbs={[{ name: t(lang, "home"), href: href(lang) }, { name: t(lang, "knowTitle"), href: "" }]} /><KnowPage lang={lang} known={known} /></> };
  if (what === "cart" && parts.length === 1) return cartSheet(lang);
  const leaf = what === "read" && parts.length === 2 ? shop().found?.leaves.find((one) => one.slug === parts[1]) : undefined;
  if (leaf) {
    const is = saidIn(leaf, lang), cover = shotsIn(is.body)[0]?.url, here = href(lang, leafPath(leaf.slug)), crumbs = [{ name: t(lang, "home"), href: href(lang) }, { name: is.title, href: here }];
    return { status: 200, title: is.title, about: is.about, path: here, prose: true, cover, ld: [leafLd(at, lang, leaf, cover), crumbsLd(at, crumbs)], main: (shell) => <><Breadcrumbs lang={lang} crumbs={crumbs.map((one, i) => (i ? { ...one, href: "" } : one))} /><ReadPage leaf={leaf} shell={shell} /></> };
  }
  return gone(lang);
}
/** The basket, and what just happened in it. */
export const cartSheet = (lang: Lang, told?: Told): Sheet => ({ status: 200, title: t(lang, "cart"), path: href(lang, "cart"), cart: true, hidden: true, alone: true, main: (shell) => <CartPage shell={shell} told={told} /> });
export const cartParts = (lang: Lang, told?: Told): string => text(<><CountPart />{brandCount(lang)}<BasketPanel data={shellData(lang)} /></>) + inner(lang, cartSheet(lang, told));
const brandCount = (lang: Lang) => { const front = frontOf(); return front && <CountHere shop={shopOf(lang, front)} />; };
/** The checkout, at one of its steps. */
export const checkoutSheet = (lang: Lang, view: Omit<CheckoutView, "shell">): Sheet => ({ status: 200, title: t(lang, view.review ? "reviewTitle" : "checkoutTitle"), path: href(lang, "checkout"), hidden: true, bare: !shop().set.rings, main: (shell) => <CheckoutPage {...view} shell={shell} /> });
/** An order, for whoever has its address. */
export const orderSheet = (lang: Lang, order: Order, pot: Pot, card: DueNow = { now: pot.owes, all: pot.owes, is: "all" }): Sheet => ({ status: 200, title: t(lang, "orderTitle", { n: order.number }), path: href(lang, `orders/${order.web!.key}`), hidden: true, bare: true, main: (shell) => <OrderPage order={order} pot={pot} card={card} shell={shell} /> });
/** An order in the books as its page: with what is still to pay on it today. */
export function orderFor(lang: Lang, box: Box, order: Order, today: string): Sheet {
  const pot = tillOf(box).order(order);
  return orderSheet(lang, order, pot, dueNow(box, pot, today));
}
export const gone = (lang: Lang): Sheet => ({ status: 404, title: t(lang, "notFound"), path: href(lang), hidden: true, main: () => <Gone lang={lang} /> });
function Gone({ lang }: { lang: Lang }) {
  return (
    <div className="wrap grid justify-items-start gap-4 py-10">
      <h1 className="m-0 font-display text-3xl">{t(lang, "notFound")}</h1><p className="m-0 max-w-[60ch] text-mute">{t(lang, "notFoundText")}</p>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">{shop().goods.groups.filter((one) => !one.parent).slice(0, 12).map((one) => <li key={one.id}><a href={groupHref(lang, one)} className="inline-flex min-h-11 items-center rounded-full bg-tint px-4 text-sm font-semibold text-brand no-underline hover:bg-well">{one.name}</a></li>)}</ul>
    </div>
  );
}

function Body({ sheet, shell }: { sheet: Sheet; shell: ShellData }) {
  const filters = <><svg aria-hidden="true" width="0" height="0" className="absolute" dangerouslySetInnerHTML={{ __html: GLAZE_FILTER_INNER }} /><Cut /></>;
  if (sheet.whole) return <>{filters}{sheet.main(shell)}</>;
  const front = frontOf();
  if (front) return <>{filters}<Framed shop={shopOf(shell.lang, front)} bare={sheet.bare}>{sheet.main(shell)}</Framed></>;
  return (
    <>
      {filters}
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-card focus:px-4 focus:py-3 focus:text-ink">{t(shell.lang, "skip")}</a>
      {sheet.bare ? <HeaderEnclosed data={shell} /> : <Header data={shell}><SearchBox data={shell} asked={sheet.asked} /></Header>}
      <main id="main" tabIndex={-1} className="outline-none">{sheet.main(shell)}</main>
      <Footer shell={shell} slim={!!sheet.bare} noPromises={sheet.cart ? countOf(shop().cart) > 0 : sheet.at === "home" && partsOf().includes("top")} />
      {!sheet.bare && !sheet.alone && <FloatContact data={shell} at={sheet.at ?? null} bar={!sheet.bar} />}
      {!sheet.bare && !sheet.alone && shop().set.ask && <CounterSheet lang={shell.lang} view={{ reply: answer(shell.lang, ""), tries: tries(shell.lang), sent: null }} shell={shell} />}
    </>
  );
}
const safe = (words: string) => words.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Which clothes a page wears: the big shop's, a brand's own, or both, where the brand's bar stands round a page of the big shop. */
export const clothesOf = (sheet: Sheet): "shop" | "brand" | "both" => (sheet.whole ? "brand" : frontOf() ? "both" : "shop");
/** The whole page. `css` and `js` are the addresses of its files. */
export function paper(lang: Lang, sheet: Sheet, { at, css, js, chat }: { at: string; css: string[]; js: string; /** The window to write to us in, where it is on. */ chat?: boolean }): string {
  const { house, site, set, langs, area, path } = shop(), shell = shellData(lang, { current: sheet.current, bare: sheet.bare }), look = site?.look ?? house.look, front = frontOf(), mode = front ? modeOf(front) : site?.mode ?? "light", cover = srcOf(sheet.cover), title = sheet.title === shopName() ? sheet.title : `${sheet.title} | ${shopName()}`;
  const meta = (name: string, value: string | undefined, by = "name") => (value ? `<meta ${by}="${name}" content="${safe(value)}">` : "");
  return `<!doctype html><html lang="${lang}" data-mode="${mode}" data-area="${area}" ${wornTag(look, house.letters, house)}${front && !sheet.whole ? ` style="${safe(worn(front))}"` : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${safe(title)}</title>${meta("description", sheet.about)}${sheet.hidden ? meta("robots", "noindex") : `<link rel="canonical" href="${safe(at + sheet.path)}">${langs.length > 1 ? langs.map((one) => `<link rel="alternate" hreflang="${one}" href="${safe(at + href(one, path))}">`).join("") : ""}`}${meta("og:title", sheet.title, "property")}${meta("og:site_name", shopName(), "property")}${meta("og:description", sheet.about, "property")}${meta("og:type", "website", "property")}${sheet.hidden ? "" : meta("og:url", at + sheet.path, "property")}${sheet.share ? `${meta("og:image", at + sheet.share, "property")}${meta("og:image:type", "image/jpeg", "property")}${meta("og:image:width", "1200", "property")}${meta("og:image:height", "630", "property")}${meta("og:image:alt", sheet.title, "property")}${meta("twitter:card", "summary_large_image")}` : cover ? meta("og:image", new URL(cover, at).href, "property") : ""}<link rel="icon" href="${house.icon ? `/app/icon/192.png?v=${safe(house.icon)}` : "data:,"}">${css.map((one) => `<link rel="stylesheet" href="${one}">`).join("")}<script src="${js}" defer></script>${chat ? `<script src="/in/web.js" async></script>` : ""}${sheet.hidden ? "" : ldTag([storeLd(at), ...(sheet.ld ?? [])])}</head><body${set.across ? ` style="--cards-lg:repeat(${set.across},minmax(0,1fr))"` : ""}>${text(<Body sheet={sheet} shell={shell} />)}</body></html>`;
}
/** Only what a page is, without the frame: the script puts the parts that changed where they stand. */
export const inner = (lang: Lang, sheet: Sheet): string => text((sheet.piece ?? sheet.main)(shellData(lang, { current: sheet.current })));
/** What stands under the search field while somebody types. */
export function soon(lang: Lang, said: string): string {
  const { goods, set } = shop(), q = readAsk(new URLSearchParams({ q: said })).q, { items: all, searchedAs } = search(goods, q, lang, set.searchWords, minorDigits(shop().house.currency));
  const shelves = q ? matchShelves(goods, q, 4).map((one) => ({ id: one.id, label: one.name, href: groupHref(lang, one), photo: photoOf(inGroup(one)) })) : [];
  const brands = q ? matchBrands(goods, q, 4).map((one) => ({ name: one.name, n: one.n, href: `${href(lang, "collections/all")}?brand=${encodeURIComponent(one.name)}` })) : [];
  return text(<Suggestions searchedAs={searchedAs} data={shellData(lang)} asked={q} cards={all.slice(0, 6).map((one) => toCard(lang, one))} many={all.length} shelves={shelves} brands={brands} />);
}
/** After something went into the basket: what it says everywhere, and the moment that tells of it. */
export function putParts(lang: Lang, ids: string[], note: string): string {
  const shell = shellData(lang), [id = ""] = ids, product = shop().goods.of.get(id);
  return text(<>{(!note || ids.length > 1) && <i data-went={countOf(shop().cart)} />}<CountPart />{brandCount(lang)}<BasketPanel data={shell} /><AddedMoment lang={lang} added={note && ids.length < 2 ? null : ids} />{product && <Held view={{ lang, product, cart: shop().cart, cartHref: shell.cartHref }} chosen={id} />}<p className="col-span-2 m-0 text-center text-sm font-semibold text-sale empty:-mt-3" role="status" data-part="note">{note}</p></>);
}
