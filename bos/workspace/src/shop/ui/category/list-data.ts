// origin: a partner's screen, taken over as code and set on the box. All that a list of goods draws: a category, or what a search found.
import { offOf, type Group, type Product } from "../../goods.ts";
import { bandsOf, chosenIn, NOTHING, PAGE, sift, sorted, SORTS, turned, writeAsk, type Ask, type Band } from "../../list.ts";
import { money, t, type WordKey } from "../../lib/i18n.ts";
import { shop, type Lang } from "../../lib/now.ts";
import { brandsIn, groupHref, inGroup, photoOf, toCard, type CardProduct } from "../../lib/shell.ts";

export type Pick_ = { name: "brand" | "group" | "price" | "stock" | "sale"; value: string; label: string; n: number; on: boolean; /** The same list with this turned round. */ href: string };
export type ChooseBy = { title: string; all: { label: string; href: string; current: boolean } | null; tiles: { label: string; href: string; photo: string | null; n: number; current: boolean }[] };
export type ListView = {
  lang: Lang; here: string; ask: Ask; count: number; /** Before anything was narrowed down. */ all: number; cards: CardProduct[]; more: { href: string; n: number } | null; clear: string
  brands: Pick_[]; groups: Pick_[]; bands: Pick_[]; stock: Pick_ | null; sale: Pick_ | null; chosen: Pick_[]; quick: Pick_[]; sorts: { href: string; label: string; short?: string; on: boolean }[]
};
const bandWords = (lang: Lang, one: Band) => (one.to === undefined ? t(lang, "over", { v: money(lang, one.from) }) : one.from ? `${money(lang, one.from)} – ${money(lang, one.to)}` : t(lang, "under", { v: money(lang, one.to) }));
const topOf = (one: Product): string => { const { groupBy } = shop().goods, group = groupBy.get(one.group); return group?.parent ?? one.group; };

/** `byGroup`: the goods come from more than one category, so they may be narrowed down to some of them. */
export function listView(lang: Lang, all: Product[], ask: Ask, here: string, { byGroup = false }: { byGroup?: boolean } = {}): ListView {
  const { goods } = shop(), to = (next: Ask) => here + writeAsk(next), kept = sorted(sift(all, ask, topOf), ask.sort), but = (name: Pick_["name"]) => sift(all, ask, topOf, name);
  const pick = (name: Pick_["name"], value: string, label: string, n: number, on: boolean): Pick_ => ({ name, value, label, n, on, href: to(turned(ask, name, value)) });
  const makers = brandsIn(all), withBrand = but("brand"), brands = makers.length > 1 ? makers.map((one) => pick("brand", one.name, one.name, withBrand.filter((each) => each.brand === one.name).length, ask.brand.includes(one.name))) : [];
  const withGroup = but("group"), groups = byGroup ? goods.groups.filter((one) => !one.parent && all.some((each) => topOf(each) === one.id)).map((one) => pick("group", one.id, one.name, withGroup.filter((each) => topOf(each) === one.id).length, ask.group.includes(one.id))) : [];
  const spans = bandsOf(all), withPrice = but("price"), bands = spans.map((one) => pick("price", one.id, bandWords(lang, one), withPrice.filter((each) => each.price !== null && each.price >= one.from && (one.to === undefined || each.price < one.to)).length, ask.price === one.id));
  const here_ = all.filter((one) => one.state === "in").length, less = all.filter((one) => offOf(one.price, one.was) > 0).length;
  const stock = (here_ > 0 && here_ < all.length) || ask.stock ? pick("stock", "1", t(lang, "stateIn"), but("stock").filter((one) => one.state === "in").length, ask.stock) : null, sale = (less > 0 && less < all.length) || ask.sale ? pick("sale", "1", t(lang, "onSale"), but("sale").filter((one) => offOf(one.price, one.was) > 0).length, ask.sale) : null;
  const shownGroups = groups.length > 1 ? groups : [], everything = [stock, sale, ...shownGroups, ...brands, ...bands].filter((one): one is Pick_ => !!one), names: Record<string, [WordKey, WordKey?]> = { "": ["sortFeatured"], up: ["sortUp", "sortUpShort"], down: ["sortDown", "sortDownShort"], save: ["sortSaving", "sortSavingShort"] };
  const left = kept.length - ask.n;
  return {
    lang, here, ask, count: kept.length, all: all.length, cards: kept.slice(0, ask.n).map((one) => toCard(lang, one)), more: left > 0 ? { href: to({ ...ask, n: ask.n + PAGE }), n: Math.min(PAGE, left) } : null, clear: to({ ...NOTHING, q: ask.q, sort: ask.sort }),
    brands, groups: shownGroups, bands, stock, sale, chosen: everything.filter((one) => one.on), quick: [stock, sale, ...shownGroups, ...brands.slice(0, 3), ...bands].filter((one): one is Pick_ => !!one),
    sorts: SORTS.filter((one) => one !== "save" || less > 0).map((one) => { const [label, short] = names[one]!; return { href: to({ ...ask, sort: one, n: PAGE }), label: t(lang, label), ...(short ? { short: t(lang, short) } : {}), on: ask.sort === one }; }),
  };
}
export const chosenCount = (view: ListView) => chosenIn(view.ask);
/** A category with others inside shows those, whatever it stands in itself; one without shows its neighbours; everything shows the categories. */
export function chooseBy(lang: Lang, group: Group | undefined): ChooseBy | null {
  const { goods } = shop(), tile = (one: Group) => ({ label: one.name, href: groupHref(lang, one), photo: photoOf(inGroup(one)), n: one.products.length, current: one.id === group?.id });
  if (!group) { const top = goods.groups.filter((one) => !one.parent); return top.length > 1 ? { title: t(lang, "byGroup"), all: null, tiles: top.map(tile) } : null; }
  const over = group.parent && !group.subs.length ? goods.groupBy.get(group.parent) : group, inside = over?.subs.flatMap((id) => goods.groupBy.get(id) ?? []) ?? [];
  return over && inside.length > 1 ? { title: t(lang, "byType"), all: { label: t(lang, "viewAll"), href: groupHref(lang, over), current: over.id === group.id }, tiles: inside.map(tile) } : null;
}
