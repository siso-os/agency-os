// origin: a partner's screen, taken over as code and set on the box. What the frame round every page of the shop draws: its bar, its
// menus, the strip at the foot of a phone and the footer. All of it comes from the shop's settings and its goods.
import { offOf, saidOf, type Group, type Product } from "../goods.ts";
import { shotOf } from "./images.ts";
import { isDusk, openSaid } from "./visit.ts";
import { MOST_AREAS, type CardLook, type Mark, type Place } from "../settings.ts";
import { deliveryLine } from "./delivery.ts";
import { money, shelfText, t } from "./i18n.ts";
import { footLeaves } from "../found.ts";
import { foreign, href, own, ownLang, shop, shopName, type Lang } from "./now.ts";

export type NavLink = { label: string; href: string; hreflang?: string };
export type MiniDeal = { name: string; href: string; photo: string | null; price: number; was: number };
export type MenuItem = { label: string; href: string; id: string; icon: string | null; subs: (NavLink & { photo: string | null })[]; brands: { name: string; href: string }[]; deals: MiniDeal[] };
export type PlaceInfo = { id: string; label: string; address: string; map: string; /** Its front as it looks at this hour first, then in the other light. */ pictures: string[]; open: ReturnType<typeof openSaid> };
export type AreaInfo = { key: number; id: string; name: string; phone: string; place: PlaceInfo | null };
export type PromiseCard = { id: string; mark: Mark; title: string; note: string; text: string; free?: boolean };
export type CardProduct = { id: string; href: string; name: string; brand: string | null; price: number | null; was: number | null; state: Product["state"]; photo: string | null; /** It in a room, or near: shown when somebody points at it, or asks for the whole list so. */ scene?: string; /** That photo is only a part of it from near: no room. */ near?: true; from: boolean; /** The word on the shelf, where there is one. */ says?: string; /** Compact colour swatch strip for multi-colour families. */ colours?: Product["colours"] };

export const productHref = (lang: Lang, one: Pick<Product, "id" | "slug">, option?: string) => `${href(lang, `products/${one.slug}/${encodeURIComponent(one.id)}`)}${option && option !== one.id ? `?v=${encodeURIComponent(option)}` : ""}`;
export const groupHref = (lang: Lang, one: Pick<Group, "id" | "slug">) => href(lang, `collections/${one.slug}/${encodeURIComponent(one.id)}`);
export const searchHref = (lang: Lang, q: string) => `${href(lang, "search")}?q=${encodeURIComponent(q)}`;
/** A thing as a card shows it. Where one of its options was asked for by name, that one is on it, with its own photo and price. */
export const toCard = (lang: Lang, p: Product): CardProduct => {
  const lead = p.lead ? p.variants.find((one) => one.id === p.lead) : undefined, state = lead?.state ?? p.state, allAsk = !lead && p.variants.length > 0 && p.variants.every((one) => one.supply?.askDays !== undefined), says = shelfText(lang, { ...saidOf(lead ? { variants: [lead] } : p), state }) ?? (allAsk ? t(lang, "checkAvailability") : undefined), face = lead ?? p.variants.find((one) => one.photoAt === 0), scenes = (face?.more ?? []).map((i) => p.photos[i]!).filter((ref) => shotOf(ref)?.scene), scene = scenes.find((ref) => shotOf(ref)!.scene !== 'near') ?? scenes[0];
  return { id: p.id, href: productHref(lang, p, lead?.id), name: p.name, brand: p.brand, price: lead ? lead.price : p.price, was: lead ? lead.was : p.was, state, photo: p.photos[lead?.photoAt ?? 0] ?? p.photos[0] ?? null, ...(scene ? { scene, ...(shotOf(scene)!.scene === 'near' ? { near: true as const } : {}) } : {}), from: !lead && p.variants.some((one) => one.price !== null && p.price !== null && one.price > p.price), ...(says ? { says } : {}), ...(p.colours && p.colours.length > 1 ? { colours: p.colours } : {}) };
};
/** What it is on the web with less off first. What cannot be had is no offer. */
export const dealsIn = (all: Product[]): Product[] => all.filter((one) => one.state !== "out" && offOf(one.price, one.was) > 0).sort((a, z) => offOf(z.price, z.was) - offOf(a.price, a.was) || (a.id < z.id ? -1 : 1));
export const brandsIn = (all: Product[]): { name: string; n: number }[] => { const n = new Map<string, number>(); for (const one of all) if (one.brand) n.set(one.brand, (n.get(one.brand) ?? 0) + 1); return [...n].map(([name, many]) => ({ name, n: many })).sort((a, z) => z.n - a.n || a.name.localeCompare(z.name)); };
export const inGroup = (one: Group | undefined): Product[] => (one?.products ?? []).flatMap((id) => shop().goods.byId.get(id) ?? []);

const placeInfo = (lang: Lang, one: Place): PlaceInfo => ({ id: one.id, label: own(one.name, lang), address: one.address, map: one.map ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(one.address)}`, pictures: (isDusk() ? [one.pictureEvening, one.picture] : [one.picture, one.pictureEvening]).filter((each): each is string => !!each), open: openSaid(lang, one.hours) });
/** The shops one can walk into that have a photo, each with the number to ring there. */
export const visitsOf = (lang: Lang): (PlaceInfo & { phone: string })[] => { const { areas = [], places = [] } = shop().set; return places.filter((one) => !one.store && (one.picture || one.pictureEvening)).slice(0, 6).map((one) => ({ ...placeInfo(lang, one), phone: areas.find((area) => area.place === one.id)?.phone ?? "" })); };
export function areasHere(lang: Lang): AreaInfo[] {
  const { areas = [], places = [] } = shop().set;
  return areas.slice(0, MOST_AREAS).map((one, key) => { const place = places.find((each) => each.id === one.place); return { key, id: one.id, name: own(one.name, lang), phone: one.phone ?? "", place: place ? placeInfo(lang, place) : null }; });
}
/** Only what the shop wrote itself, and what follows from how it delivers: nothing is promised for it. */
export function promises(lang: Lang, total?: number): PromiseCard[] {
  const written = (shop().set.promises ?? []).map((one): PromiseCard => ({ id: one.id, mark: one.mark, title: own(one.title, lang), note: own(one.note, lang), text: own(one.text, lang) })).filter((one) => one.title), way = deliveryLine(lang, total ?? 0);
  if (!way) return written;
  const at = Math.min(1, written.length);
  return [...written.slice(0, at), { id: "way", mark: "truck", title: way.line, note: way.note ?? "", text: "", ...(way.free ? { free: true } : {}) }, ...written.slice(at)];
}

export function shellData(lang: Lang, { current = null, bare = false }: { current?: string | null; bare?: boolean } = {}) {
  const { goods, set, langs, path, house, area } = shop(), other = langs.find((one) => one !== lang), areas = areasHere(lang), homes = new Set(areas.map((one) => one.place?.id)), places = set.places ?? [], deals = dealsIn(goods.products);
  const menu = goods.groups.filter((one) => !one.parent).map((group): MenuItem => {
    const products = inGroup(group), sub = group.subs.flatMap((id) => goods.groupBy.get(id) ?? []);
    return {
      label: group.name, href: groupHref(lang, group), id: group.id, icon: photoOf(products),
      subs: sub.length ? sub.map((one) => ({ label: one.name, href: groupHref(lang, one), photo: photoOf(inGroup(one)) })) : products.slice(0, 8).map((one) => ({ label: one.name, href: productHref(lang, one), photo: one.photos[0] ?? null })),
      brands: brandsIn(products).slice(0, 6).map(({ name }) => ({ name, href: searchHref(lang, name) })),
      deals: dealsIn(products).slice(0, 2).map((one) => ({ name: one.name, href: productHref(lang, one), photo: one.photos[0] ?? null, price: one.price!, was: one.was! })),
    };
  });
  const links = (group: "about" | "policy"): NavLink[] => (set.links ?? []).filter((one) => (one.group ?? "about") === group).map((one) => ({ label: own(one.label, lang), href: one.href, hreflang: foreign(lang) }));
  const promised = promises(lang), said = promised.map((one) => one.title);
  return {
    lang, bare, name: shopName(), logo: house.logo ?? null, homeHref: href(lang), cartHref: href(lang, "cart"), checkoutHref: href(lang, "checkout"), allHref: href(lang, "collections/all"), searchAction: href(lang, "search"),
    other: other ? { label: t(other, "langName"), href: `${href(other, path)}`, hreflang: other } satisfies NavLink : null,
    ticker: [...said, ...(set.hours ? [t(lang, "askHours", { h: set.hours })] : [])].slice(0, 5), menu, current, areas, area, chats: set.chats ?? [], hours: set.hours ?? "",
    offices: places.filter((one) => !homes.has(one.id) && !one.store).map((one) => placeInfo(lang, one)), stores: places.filter((one) => one.store).map((one) => placeInfo(lang, one)), placesHref: places.length || areas.some((one) => one.place) ? "#places" : null,
    policy: links("policy"), about: [...footLeaves(shop().found, lang).map((one) => ({ label: one.title, href: href(lang, one.path), ...(one.lang === lang ? {} : { hreflang: one.lang }) })), ...links("about"), ...(shop().found?.help ? [{ label: lang === "vi" ? "Trợ giúp" : "Help", href: shop().found!.help!.home(lang) }] : []), ...(shop().found?.news ? [{ label: lang === "vi" ? "Nhận thư của chúng tôi" : "Letters by mail", href: shop().found!.news!(lang) }] : [])], promises: promised.slice(0, 4), tagline: own(set.tagline, lang) || house.line || "", seller: set.seller?.trim() ?? "", brands: brandsIn(goods.products).slice(0, 14), allBrands: brandsIn(goods.products).length,
    deals: deals.length > 0, year: new Date(shop().now).getUTCFullYear(), popular: (set.popular?.length ? set.popular : brandsIn(goods.products).slice(0, 3).map((one) => one.name)).map((label) => ({ label, href: searchHref(lang, label) })),
    card: (set.card ?? "framed") as CardLook, bar: set.bar ?? "brand", own: ownLang(), total: money(lang, 0),
  };
}
export type ShellData = ReturnType<typeof shellData>;
export const photoOf = (all: Product[]): string | null => {
  const seen = all.filter((one) => one.photos.length), here = seen.filter((one) => one.state !== "out");
  return (here.length ? here : seen).reduce<Product | undefined>((best, one) => (best && (best.price ?? 0) >= (one.price ?? 0) ? best : one), undefined)?.photos[0] ?? null;
};
