// origin: a partner's screen, taken over as code and set on the box. What the first page shows: what is on sale, sorted by price and by shelf,
// and the shelves themselves two by two. All of it follows from the goods; which parts there are, and in which order, is a setting.
import { knowHref, knownOf } from "../../lib/know.ts";
import { offOf, type Group, type Product } from "../../goods.ts";
import { bandsOf } from "../../list.ts";
import { money, t } from "../../lib/i18n.ts";
import { href, own, shop, type Lang } from "../../lib/now.ts";
import { brandsIn, dealsIn, groupHref, inGroup, photoOf, productHref, searchHref, toCard, type CardProduct, visitsOf } from "../../lib/shell.ts";
import { cornerOf, roomOf, writeStand, type Room } from "../../room.ts";
import { homeParts, type HomePart, type Scene } from "../../settings.ts";
import { stageOf, whyBannersFor, type StagePic, type WhyBannerItem } from "../../lib/scenery.ts";
import type { PromiseCard } from "../../lib/shell.ts";

/** What an address asks of a room on this page: which room, what stands in it, and for which spot one is choosing. */
export type RoomAsk = { room?: string | null; stand?: string | null; at?: string | null };
export type DealTab = { key: string; label: string; href: string; pills: { g: string; label: string; href: string }[]; items: (CardProduct & { g: string })[] };
export type PairTab = { id: string; slug: string; title: string; href: string; photo: string | null; stage: StagePic; corner: ReturnType<typeof cornerOf>; count: number; pills: { label: string; href: string; photo: string | null }[]; items: CardProduct[] };
const PER_PILL = 5, PILLS = 6, PAIRS = 3, PER_SHELF = 8, FEW = 4;

export const partsOf = (): HomePart[] => homeParts(shop().set.home).filter((one) => !one.off).map((one) => one.id);
export const scenesOf = (): Scene[] => (shop().set.scenes ?? []).filter((one) => !one.off);
/** A room somebody of the house put together, as it stands today. */
export type ReadyRoom = { key: string; title: string; href: string; room: Room };
const READY = 5, ENOUGH = 3;
/** The ready-made rooms that do not stand on this page already, one of each room in turn. The room on top comes last: its picture was just seen. */
export function readyOf(lang: Lang): ReadyRoom[] {
  const { goods } = shop(), by = scenesOf().reverse().map((scene) => {
    const now = roomOf(goods, scene);
    return (now?.sets ?? []).flatMap((one): ReadyRoom[] => {
      const stand = writeStand(one.with), room = one.id === now!.set ? null : roomOf(goods, scene, { stand });
      return room && room.n >= ENOUGH ? [{ key: `${scene.id}-${one.id}`, title: own(one.name, lang), href: `${href(lang)}?room=${scene.id}&stand=${stand}#rm-${scene.id}`, room }] : [];
    });
  });
  const all = Array.from({ length: Math.max(0, ...by.map((one) => one.length)) }, (_, i) => by.flatMap((one) => one[i] ?? [])).flat();
  return all.length < ENOUGH ? [] : all.slice(0, READY);
}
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
  const tabs = shop().goods.groups.filter((one) => !one.parent).map((group): PairTab => {
    const all = inGroup(group), ready = all.filter((one) => one.state !== "out" && one.photos.length), deals = dealsIn(ready), items = [...deals, ...ready.filter((one) => !deals.includes(one))].slice(0, PER_SHELF), stage = stageOf(group, undefined, shop().set.stagePictures);
    return { id: group.id, slug: group.slug, title: group.name, href: groupHref(lang, group), photo: photoOf(all), stage, corner: cornerOf(shop().goods, stage.corner), count: all.length, pills: pillsOf(lang, group, all), items: items.map((one) => toCard(lang, one)) };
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
/** Where a picture banner leads that has no address of its own: to what is good to know of the same subject. */
const ABOUT: Record<string, string> = { brought: "bring", way: "bring", made: "promise", shown: "open" }, MARKED: Partial<Record<PromiseCard["mark"], string>> = { truck: "bring", back: "back", shield: "promise" };
export const panelsOf = (lang: Lang, promises: readonly PromiseCard[] = []): WhyBannerItem[] => {
  const known = new Set<string>([...knownOf(lang).map((one) => one.id), ...(visitsOf(lang).length ? ["open"] : [])]), all = whyBannersFor(lang, shop().set, promises, (path) => href(lang, path));
  return known.size < 2 ? all : all.map((one) => { const mark = promises.find((each) => each.id === one.id)?.mark, to = ABOUT[one.id] ?? (mark && MARKED[mark]); return one.href || !to || !known.has(to) ? one : { ...one, href: knowHref(lang, to) }; });
};
