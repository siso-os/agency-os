// origin: a partner's screen, taken over as code and set on the box. What search engines and shopping lists read about the shop: structured data
// (schema.org), the list of every page, and the feed of goods. Nothing is made up here: no terms the shop did not write, no stars but those of people who bought it.
import { knowHref, knownOf } from "./know.ts";
import { minorDigits } from "@siso-blocks/bos";
import type { Product, State, Variant } from "../goods.ts";
import type { Heard } from "../../found/heard.ts";
import { leafPath, saidIn, type Shown } from "../../found/leaf.ts";
import { fold } from "../../base/fold.ts";
import { href, shop, shopName, type Lang } from "./now.ts";
import { srcOf } from "./images.ts";
import { productHref } from "./shell.ts";
import { plainText } from "./text.ts";

type Json = Record<string, unknown>;
const HAVE: Record<State, string> = { in: "https://schema.org/InStock", order: "https://schema.org/BackOrder", out: "https://schema.org/OutOfStock" };
const LISTED: Record<State, string> = { in: "in_stock", order: "backorder", out: "out_of_stock" };
/** 1250 as "12.50": the way every list of goods wants its prices, whatever the reader's language. */
export const plainPrice = (cents: number, currency: string) => { const n = minorDigits(currency); return (cents / 10 ** n).toFixed(n); };
/** The number under the bars that the whole world knows a thing by: its last figure proves the rest. A house's own numbers (they begin with a 2) mean nothing outside it. */
export const gtinOf = (code: string): string | undefined => { const n = code.replace(/[\s-]/g, ""); return /^(\d{8}|\d{12,14})$/.test(n) && !/^(0{0,2}2|0{1,2}4)\d{11,12}$/.test(n.length === 13 || n.length === 14 ? n : "") && [...n].reverse().reduce((sum, one, i) => sum + Number(one) * (i % 2 ? 3 : 1), 0) % 10 === 0 && !/^0+$/.test(n) ? n : undefined; };
const cut = (text: string, most: number) => (text.length <= most ? text : `${text.slice(0, most - 1).replace(/\s+\S*$/, "")}…`);
export const lineOf = (text: string, most = 160) => cut(plainText(text).replace(/\s+/g, " ").trim(), most);
/** Inside a script element nothing may end it. */
export const ldTag = (all: Json[]) => all.map((one) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...one }).replace(/</g, "\\u003c")}</script>`).join("");

export function storeLd(at: string): Json {
  const { set, house } = shop(), place = (set.places ?? []).find((one) => !one.store), phone = set.areas?.find((one) => one.phone)?.phone, same = (set.chats ?? []).map((one) => one.href).filter((one) => one.startsWith("https://"));
  return { "@type": "OnlineStore", "@id": `${at}${shop().base}/#store`, name: house.name, url: `${at}${shop().base}/`, ...(phone ? { telephone: phone } : {}), ...(place ? { address: { "@type": "PostalAddress", streetAddress: place.address } } : {}), ...(same.length ? { sameAs: same } : {}) };
}
/** The first page: the shop as a site, and where it is searched. */
export const siteLd = (at: string, lang: Lang): Json => ({ "@type": "WebSite", name: shopName(), url: at + href(lang), inLanguage: lang, publisher: { "@id": `${at}${shop().base}/#store` }, potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${at}${href(lang, "search")}?q={search_term_string}` }, "query-input": "required name=search_term_string" } });
export const crumbsLd = (at: string, crumbs: { name: string; href: string }[]): Json => ({ "@type": "BreadcrumbList", itemListElement: crumbs.map((one, i) => ({ "@type": "ListItem", position: i + 1, name: one.name, ...(one.href ? { item: at + one.href } : {}) })) });
export const listLd = (at: string, lang: Lang, name: string, here: string, all: Product[]): Json => ({ "@type": "CollectionPage", name, url: at + here, inLanguage: lang, mainEntity: { "@type": "ItemList", numberOfItems: all.length, itemListElement: all.slice(0, 60).map((one, i) => ({ "@type": "ListItem", position: i + 1, url: at + productHref(lang, one) })) } });
const full = (at: string, ref: string | undefined) => { const src = srcOf(ref); return src ? new URL(src, at).href : undefined; };

/** What buyers said of it. The stars are of everybody who bought it and answered, the words of those that stand on the page. */
const heardLd = (one: Heard | undefined): Json => (one ? { aggregateRating: { "@type": "AggregateRating", ratingValue: one.stars, ratingCount: one.n, bestRating: 5, worstRating: 1 }, ...(one.shown.length ? { review: one.shown.slice(0, 20).map((each) => ({ "@type": "Review", author: { "@type": "Person", name: each.who }, datePublished: new Date(each.at).toISOString().slice(0, 10), reviewRating: { "@type": "Rating", ratingValue: each.score, bestRating: 5, worstRating: 1 }, ...(each.words ? { reviewBody: each.words } : {}) })) } : {}) } : {});
/** A page of words: who wrote it and when. */
export function leafLd(at: string, lang: Lang, one: Shown, picture?: string): Json {
  const is = saidIn(one, lang), image = full(at, picture);
  return { "@type": "Article", headline: is.title, ...(is.about ? { description: is.about } : {}), url: at + href(lang, leafPath(one.slug)), inLanguage: is.lang, datePublished: one.day, dateModified: new Date(Math.max(is.at, Date.parse(one.day))).toISOString().slice(0, 10), ...(one.sign ? { author: { "@type": "Person", name: one.sign } } : { author: { "@id": `${at}${shop().base}/#store` } }), publisher: { "@id": `${at}${shop().base}/#store` }, ...(image ? { image } : {}) };
}
/** `heardThere`: what buyers said stands on that page as well. */
export function productLd(at: string, lang: Lang, p: Product, heardThere = true): Json {
  const { currency } = shop().house, photos = p.photos.flatMap((ref) => full(at, ref) ?? []), many = p.variants.length > 1, address = at + productHref(lang, p), about = lineOf(p.words, 5000), heard = heardLd(!heardThere ? undefined : shop().found?.heard.get(p.id));
  const shared = { name: p.name, ...(about ? { description: about } : {}), ...(p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}) };
  const offer = (v: Variant): Json => ({ "@type": "Offer", url: at + productHref(lang, p, many ? v.id : undefined), price: plainPrice(v.price!, currency), priceCurrency: currency, availability: HAVE[v.state], itemCondition: "https://schema.org/NewCondition", seller: { "@id": `${at}${shop().base}/#store` }, ...(v.was !== null ? { priceSpecification: { "@type": "UnitPriceSpecification", priceType: "https://schema.org/StrikethroughPrice", price: plainPrice(v.was, currency), priceCurrency: currency } } : {}) });
  const one = (v: Variant): Json => ({ "@type": "Product", ...shared, ...(v.code ? { sku: v.code } : {}), ...(gtinOf(v.code) ? { gtin: gtinOf(v.code) } : {}), ...(photos.length ? { image: photos } : {}), ...(v.price !== null && v.supply?.askDays === undefined ? { offers: offer(v) } : {}) });
  if (!many) return { "@id": address, ...one(p.variants[0]!), ...heard };
  return { "@type": "ProductGroup", "@id": address, ...shared, url: address, productGroupID: p.id, ...heard, hasVariant: p.variants.map((v) => ({ ...one(v), name: [p.name, v.label].filter(Boolean).join(", "), ...(v.photoAt >= 0 ? { image: full(at, p.photos[v.photoAt]) } : {}) })) };
}

const esc = (text: string) => text.replace(/[\p{Cc}]/gu, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Every page worth finding, in each language of the shop. */
export function sitemap(at: string): string {
  const { goods, langs } = shop(), all: ((lang: Lang) => string)[] = [(lang) => href(lang), (lang) => href(lang, "collections/all"), ...goods.groups.map((one) => (lang: Lang) => href(lang, `collections/${one.slug}/${encodeURIComponent(one.id)}`)), ...goods.products.map((one) => (lang: Lang) => productHref(lang, one)), ...(shop().found?.leaves ?? []).map((one) => (lang: Lang) => href(lang, leafPath(one.slug))), ...(knownOf(langs[0]!).length ? [(lang: Lang) => knowHref(lang)] : [])];
  const url = (to: (lang: Lang) => string) => langs.map((lang) => `<url><loc>${esc(at + to(lang))}</loc>${langs.length > 1 ? langs.map((each) => `<xhtml:link rel="alternate" hreflang="${each}" href="${esc(at + to(each))}"/>`).join("") : ""}</url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${all.slice(0, 20_000).map(url).join("")}</urlset>`;
}
/** Where it stands in the shop, from the outside in. */
const kindOf = (p: Product): string | undefined => { const { groupBy } = shop().goods, group = groupBy.get(p.kind ?? p.group), over = group?.parent ? groupBy.get(group.parent) : undefined; return group && [over?.name, group.name].filter(Boolean).join(" > "); };
/** The goods as shopping lists take them (Google's product feed): one entry for each option that has a price, a picture and words. */
export function feed(at: string): string {
  const { goods, langs, house: { currency } } = shop(), lang = langs[0]!, tag = (name: string, value: string | undefined) => (value ? `<g:${name}>${esc(value)}</g:${name}>` : "");
  const items = goods.products.flatMap((p) => p.variants.flatMap((v) => {
    const many = p.variants.length > 1, photos = [...(v.photoAt >= 0 ? [p.photos[v.photoAt]!] : []), ...p.photos.filter((_, i) => i !== v.photoAt)].flatMap((ref) => full(at, ref) ?? []), about = lineOf(p.words, 5000);
    if (v.supply?.askDays !== undefined || v.price === null || !photos.length || !about) return [];
    const price = `${plainPrice(v.was ?? v.price, currency)} ${currency}`;
    return [`<item>${tag("id", v.id)}${tag("title", cut([p.name, many && v.label].filter(Boolean).join(", "), 150))}${tag("description", about)}${tag("link", at + productHref(lang, p, many ? v.id : undefined))}${tag("image_link", photos[0])}${photos.slice(1, 11).map((one) => tag("additional_image_link", one)).join("")}${tag("availability", LISTED[v.state])}${tag("price", price)}${v.was !== null ? tag("sale_price", `${plainPrice(v.price, currency)} ${currency}`) : ""}${tag("condition", "new")}${tag("brand", p.brand ?? undefined)}${tag("gtin", gtinOf(v.code))}${p.brand && !gtinOf(v.code) && fold(p.brand) === fold(shopName()) ? tag("mpn", v.code) : ""}${many ? tag("item_group_id", p.id) : ""}${tag("product_type", kindOf(p))}</item>`];
  }));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${esc(shopName())}</title><link>${esc(at + href(lang))}</link><description>${esc(shopName())}</description>${items.join("")}</channel></rss>`;
}
