// origin: a partner's screen, taken over as code and set on the box. All that one product's page draws, worked out from the store.
import { canBuy, photosOf, type Product, type Variant } from "../../goods.ts";
import type { CardLook } from "../../settings.ts";
import { t } from "../../lib/i18n.ts";
import { arrival, waysHere } from "../../lib/delivery.ts";
import { href, shop, type CartLine, type Lang } from "../../lib/now.ts";
import { brandsIn, groupHref, inGroup, promises, searchHref, toCard, type CardProduct, type NavLink, type PromiseCard, type ShellData } from "../../lib/shell.ts";
import { paragraphs, type Block } from "../../lib/text.ts";

export interface BuyView {
  lang: Lang; product: Product; shell: ShellData; cart: CartLine[]; cartHref: string; checkoutHref: string
  /** The option the page opens on; nothing when none of it can be bought. */ firstBuy: string | null
  /** Initial active option shown on the page (supports inspecting out-of-stock or check-availability colours). */ initialId: string | null
  maker: { name: string; count: number; href: string } | null
  arrives: { days: string; tomorrow: boolean } | null
  /** What of it is sold out. `open`: they came for one of these. `told`: what became of the form they sent. */ missing: { all: Variant[]; open: boolean; asks: boolean; told: Told | null }
}
export type Told = "yes" | "reach";
export interface ProductView extends BuyView {
  about: { highlights: string[]; open: Block[]; more: Block[] }; promises: PromiseCard[]; card: CardLook
  instead: CardProduct[]; insteadAll: (NavLink) | null; related: { cards: CardProduct[]; href: string | null; label: string }; crumbs: { name: string; href: string }[]
}
export const chosenVariant = (view: Pick<BuyView, "product">, chosen: string | null) => view.product.variants.find((x) => x.id === chosen) ?? null;

export function productView(lang: Lang, product: Product, shell: ShellData, asked?: string | null, told?: string | null): ProductView {
  const { goods, set, cart, now } = shop(), group = goods.groupBy.get(product.kind ?? product.group), pick = product.variants.find((one) => one.id === asked && canBuy(one)) ?? product.variants.find(canBuy) ?? null;
  const initial = (asked ? product.variants.find((one) => one.id === asked) : undefined) ?? pick ?? product.variants[0] ?? null;
  const away = product.variants.filter((one) => one.state === "out").sort((a, z) => Number(z.id === asked) - Number(a.id === asked));
  const makers = product.brand ? brandsIn(goods.products).find((one) => one.name === product.brand) : undefined, way = waysHere().find((one) => one.days && !one.pickup), beside = inGroup(group).filter((one) => one.id !== product.id);
  const price = product.price, near = price === null ? [] : [...beside].filter((one) => one.state !== "out" && one.price !== null).sort((a, z) => Math.abs(a.price! - price) - Math.abs(z.price! - price));
  const parent = group?.parent ? goods.groupBy.get(group.parent) : undefined, here = [...new Set([...beside, ...inGroup(parent), ...goods.products])].filter((one) => one.id !== product.id && one.state !== "out").slice(0, 8);
  return {
    lang, product, shell, cart, cartHref: shell.cartHref, checkoutHref: shell.checkoutHref, firstBuy: pick?.id ?? null, initialId: initial?.id ?? null, card: shell.card,
    maker: makers ? { name: makers.name, count: makers.n, href: searchHref(lang, makers.name) } : null,
    arrives: way?.days ? arrival(lang, now, way.days, set.closes ?? 18, zoneNow()) : null,
    missing: { all: away, open: !pick || !!told || away.some((one) => one.id === asked), asks: !!set.back, told: told === "yes" || told === "reach" ? told : null },
    about: splitText(product.words), promises: promises(lang, price ?? 0),
    instead: product.state === "out" ? near.slice(0, 3).map((one) => toCard(lang, one)) : [], insteadAll: group ? { label: group.name, href: `${groupHref(lang, group)}?stock=1` } : null,
    related: { cards: here.map((one) => toCard(lang, one)), href: group && beside.length ? groupHref(lang, group) : null, label: group?.name ?? "" },
    crumbs: [{ name: t(lang, "home"), href: href(lang) }, ...[parent, group].flatMap((one) => (one ? [{ name: one.name, href: groupHref(lang, one) }] : [])), { name: product.name, href: "" }],
  };
}
const zoneNow = () => shop().zone;

const OPEN_CHARS = 900, MARK = /^\s*#{2,}\s*$/m, size = (b: Block) => (b.kind === "ul" ? b.items.join(" ").length : b.text.length);
/** A list that stands first is what matters most about it; a long text opens with its beginning. */
export function splitText(text: string): { highlights: string[]; open: Block[]; more: Block[] } {
  let highlights: string[] = [], body = paragraphs(text.replace(MARK, "")), n = 0, cut = 0;
  const first = body[0];
  if (first?.kind === "ul" && first.items.length >= 2 && first.items.length <= 6) { highlights = first.items; body = body.slice(1); }
  while (cut < body.length && (cut === 0 || n + size(body[cut]!) <= OPEN_CHARS)) n += size(body[cut++]!);
  if (body.slice(cut).reduce((s, b) => s + size(b), 0) < 200) cut = body.length;
  return { highlights, open: body.slice(0, cut), more: body.slice(cut) };
}
/** The photos in the order they lie: those of the one chosen, then the first of every other option. The further ones of those come last and wait unseen (`shown`). */
export function galleryOrder(p: Pick<Product, "photos" | "variants">, chosen: string | null): { order: number[]; shown: number; leads: ReadonlySet<number> } {
  const at = p.variants.find((one) => one.id === chosen) ?? p.variants[0], all = p.photos.map((_, i) => i), leads = new Set(p.variants.flatMap((one) => (one.photoAt < 0 ? [] : [one.photoAt])));
  const own = at ? photosOf(at) : [], others = own.length ? all.filter((i) => leads.has(i) && !own.includes(i)) : all, first = [...own, ...others];
  return { order: [...first, ...all.filter((i) => !first.includes(i))], shown: first.length, leads };
}
