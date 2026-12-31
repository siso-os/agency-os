// origin: a partner's screen, taken over as code and set on the box. What the first page shows: what is on sale, sorted by price and by shelf,
// and the shelves themselves two by two. All of it follows from the goods; which parts there are, and in which order, is a setting.
import { offOf, type Group, type Product } from "../../goods.ts";
import { bandsOf } from "../../list.ts";
import { money, t } from "../../lib/i18n.ts";
import { href, own, shop, type Lang } from "../../lib/now.ts";
import { brandsIn, dealsIn, groupHref, inGroup, photoOf, productHref, searchHref, toCard, type CardProduct } from "../../lib/shell.ts";
import { HOME, type HomePart, type Scene } from "../../settings.ts";
import { stagePicFor, whyBannersFor, type WhyBannerItem } from "../../lib/scenery.ts";
import type { PromiseCard } from "../../lib/shell.ts";
import type { ResponsivePic } from "@siso-blocks/bos/pictures/shop";

/** What an address asks of a room on this page: which room, what stands in it, and for which spot one is choosing. */
export type RoomAsk = { room?: string | null; stand?: string | null; at?: string | null };
export type DealTab = { key: string; label: string; href: string; pills: { g: string; label: string; href: string }[]; items: (CardProduct & { g: string })[] };
export type PairTab = { id: string; slug: string; title: string; href: string; photo: string | null; stage: { src: string | ResponsivePic; own: boolean }; count: number; pills: { label: string; href: string; photo: string | null }[]; items: CardProduct[] };
const PER_PILL = 5, PILLS = 6, PAIRS = 3, PER_SHELF = 8, FEW = 4;

export const partsOf = (): HomePart[] => { const set = shop().set.home ?? [], known = set.filter((one) => HOME.includes(one.id)); return [...known.filter((one) => !one.off).map((one) => one.id), ...HOME.filter((id) => !known.some((one) => one.id === id))]; };
export const scenesOf = (): Scene[] => (shop().set.scenes ?? []).filter((one) => !one.off);
const topOf = (id: string): Group | undefined => { const { groupBy } = shop().goods, one = groupBy.get(id); return one?.parent ? groupBy.get(one.parent) : one; };

function tabOf(lang: Lang, key: string, label: string, to: string, all: Product[]): DealTab {
  const shelves = new Map<string, Product[]>(); for (const one of all) { const id = topOf(one.group)?.id; if (id) shelves.set(id, [...(shelves.get(id) ?? []), one]); }
  const most = [...shelves].sort((a, z) => z[1].length - a[1].length).slice(0, PILLS), shown = new Set([...all.slice(0, PER_PILL), ...most.flatMap(([, own_]) => own_.slice(0, PER_PILL))]);
  return { key, label, href: to, pills: most.length > 1 ? most.map(([id]) => { const group = topOf(id)!; return { g: id, label: group.name, href: `${groupHref(lang, group)}?sale=1` }; }) : [], items: all.filter((one) => shown.has(one)).map((one) => ({ ...toCard(lang, one), g: topOf(one.group)?.id ?? "" })) };
}
export function dealsView(lang: Lang) {
  const all = dealsIn(shop().goods.products), list = `${href(lang, "collections/all")}?sale=1`, bands = bandsOf(all), low = bands[0], high = bands.at(-1);
  if (!all.length) return null;
  const tabs = [tabOf(lang, "all", t(lang, "todayDeals"), list, all)];
  if (bands.length > 1 && low?.to) tabs.push(tabOf(lang, "low", t(lang, "under", { v: money(lang, low.to) }), `${list}&price=${low.id}`, all.filter((one) => one.price! < low.to!)));
  if (bands.length > 1 && high?.from) tabs.push(tabOf(lang, "high", t(lang, "over", { v: money(lang, high.from) }), `${list}&price=${high.id}`, all.filter((one) => one.price! >= high.from)));
  return { count: all.length, most: offOf(all[0]!.price, all[0]!.was), all: list, photos: all.flatMap((one) => one.photos.slice(0, 1)).slice(0, 4), tabs: tabs.filter((one) => one.items.length >= (one.key === "all" ? 1 : FEW)) };
}
function pillsOf(lang: Lang, group: Group, all: Product[]): PairTab["pills"] {
  const { groupBy } = shop().goods, subs = group.subs.flatMap((id) => groupBy.get(id) ?? []), here = groupHref(lang, group);
  if (subs.length > 1) return subs.slice(0, 10).map((one) => ({ label: one.name, href: groupHref(lang, one), photo: photoOf(inGroup(one)) }));
  const brands = brandsIn(all); return brands.length > 1 ? brands.slice(0, 8).map((one) => ({ label: one.name, href: `${here}?brand=${encodeURIComponent(one.name)}`, photo: photoOf(all.filter((each) => each.brand === one.name)) })) : [];
}
/** The shelves two by two: of each what can be had, with what costs less than it did first. */
export function pairsView(lang: Lang): PairTab[][] {
  const ownStages = shop().set.stagePictures ?? {};
  const tabs = shop().goods.groups.filter((one) => !one.parent).map((group): PairTab => {
    const all = inGroup(group), ready = all.filter((one) => one.state !== "out" && one.photos.length), deals = dealsIn(ready), items = [...deals, ...ready.filter((one) => !deals.includes(one))].slice(0, PER_SHELF);
    const customStage = ownStages[group.id] ?? ownStages[group.slug] ?? null;
    return { id: group.id, slug: group.slug, title: group.name, href: groupHref(lang, group), photo: photoOf(all), stage: stagePicFor(group.name, customStage), count: all.length, pills: pillsOf(lang, group, all), items: items.map((one) => toCard(lang, one)) };
  }).filter((one) => one.items.length >= FEW).slice(0, 2 * PAIRS);
  return tabs.flatMap((one, i) => (i % 2 ? [] : [tabs.slice(i, i + 2)]));
}
export const seenCards = (lang: Lang): CardProduct[] => shop().seen.flatMap((id) => shop().goods.byId.get(id) ?? []).map((one) => toCard(lang, one));
/** Products shown directly beneath the hero when no deals, rooms or photo-rich category bands qualify. */
export function featuredProducts(lang: Lang, most = 10): CardProduct[] {
  const all = [...shop().goods.products].sort((a, z) => {
    const aOut = a.state === "out" ? 1 : 0, zOut = z.state === "out" ? 1 : 0;
    if (aOut !== zOut) return aOut - zOut;
    const aPic = a.photos.length ? 0 : 1, zPic = z.photos.length ? 0 : 1;
    return aPic - zPic;
  });
  return all.slice(0, most).map((one) => toCard(lang, one));
}
/** What stands on top when the shop has no room to show: its own words beside its picture, or beside the best thing on sale. */
export function heroOf(lang: Lang) {
  const { set, goods } = shop(), first = dealsIn(goods.products).find((one) => one.photos.length) ?? goods.products.find((one) => one.photos.length && one.state !== "out");
  return { title: own(set.title, lang) || own(set.tagline, lang) || shop().house.name, line: own(set.line, lang), cover: set.cover ?? null, thing: first ? { href: productHref(lang, first), name: first.name, photo: first.photos[0]! } : null, all: href(lang, "collections/all") };
}
export const brandTiles = (lang: Lang) => brandsIn(shop().goods.products).slice(0, 14).map((one) => ({ name: one.name, href: searchHref(lang, one.name) }));
export const panelsOf = (lang: Lang, promises: readonly PromiseCard[] = []): WhyBannerItem[] => whyBannersFor(lang, shop().set, promises, (path) => href(lang, path));
