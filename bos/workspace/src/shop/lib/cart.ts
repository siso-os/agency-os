// origin: siso build. The basket: which things and how many, kept in the shopper's own browser and nothing else. What each costs, whether
// it is still there and what it all comes to is worked out here every time, from the store, so a page can never bring a price of its own.
import { cutOf, sumOf, type Sum } from "../../order-rules/order.ts";
import { percentOf } from "../../shop-brand/deals.ts";
import type { Gift } from "../../shop-brand/rewards.ts";
import { canBuy, MOST, mostOf, type Product, type Variant } from "../goods.ts";
import { dealIn, frontIn, giftHere, weeksIn } from "../perks.ts";
import { shop, type CartLine } from "./now.ts";

export const MOST_LINES = 30;
/** How many a page offers. How many there are is the shop's own business, unless it says so. */
export const mostShown = (one: Variant): number => (one.piece || shop().set.counts ? mostOf(one) : MOST);
const ID = /^[\w-]{1,64}$/;
/** `cup~2.tea~1`: what the browser keeps. Anything that is not one is left out. */
export function readCart(said: string | null | undefined): CartLine[] {
  const out: CartLine[] = [];
  for (const part of (said ?? "").split(".").slice(0, MOST_LINES)) {
    const [id = "", n = ""] = part.split("~"), qty = Number(n);
    if (ID.test(id) && Number.isInteger(qty) && qty > 0 && !out.some((one) => one.id === id)) out.push({ id, qty: Math.min(MOST, qty) });
  }
  return out;
}
export const writeCart = (cart: CartLine[]): string => cart.map((one) => `${one.id}~${one.qty}`).join(".");
export const countOf = (cart: Pick<CartLine, "qty">[]): number => cart.reduce((n, one) => n + one.qty, 0);

export type Put = { cart: CartLine[]; why?: "max" | "full" | "gone"; most?: number };
/** `qty` more of it, or, with `exact`, as many as that. None takes it out. */
export function putIn(cart: CartLine[], found: Variant | undefined, id: string, qty: number, exact = false): Put {
  const had = cart.find((one) => one.id === id), want = Math.floor(exact ? qty : (had?.qty ?? 0) + qty);
  if (want < 1) return { cart: cart.filter((one) => one.id !== id) };
  if (!found || !canBuy(found)) return { cart, why: "gone" };
  if (!had && cart.length >= MOST_LINES) return { cart, why: "full" };
  const most = mostOf(found), n = Math.min(want, most), next = had ? cart.map((one) => (one.id === id ? { id, qty: n } : one)) : [...cart, { id, qty: n }];
  return { cart: next, ...(want > most ? { why: "max" as const, most } : {}) };
}

export type BasketLine = { id: string; qty: number; product: Product; variant: Variant; most: number; /** Can be ordered as it stands. */ ok: boolean; total: number; before: number; /** What comes off it because several go together, in percent. */ percent?: string };
export type Basket = { lines: BasketLine[]; /** Ids that are not sold any more. */ gone: string[]; count: number; sum: Sum; /** What the goods come to, as the shop shows its prices. */ goods: number; saved: number; ready: boolean;
  /** Tax that comes on top of the prices. */ taxed: number; /** What going together takes off, of all of it. */ cut: number; /** It comes again every so many weeks. */ again?: number; /** What they take for their points, and what it takes off. */ gift?: Gift & { cents: number } };
export function basketOf(cart: CartLine[] = shop().cart): Basket {
  const { goods, house, set } = shop(), lines: BasketLine[] = [], gone: string[] = [], own = cart === shop().cart, front = own ? frontIn(set) : undefined, offer = dealIn(front), again = weeksIn(front, shop().again), taxIn = house.till?.taxIn !== false;
  for (const { id, qty } of cart) {
    const product = goods.of.get(id), variant = product?.variants.find((one) => one.id === id);
    if (!product || !variant || variant.price === null) { gone.push(id); continue; }
    const most = mostOf(variant), ok = canBuy(variant) && qty <= most;
    lines.push({ id, qty, product, variant, most, ok, total: variant.price * qty, before: (variant.was ?? variant.price) * qty });
  }
  const several = offer ? lines.filter((one) => offer.counts(one.product)) : [], percent = offer ? percentOf(offer.deal, countOf(several), !!again) : "0"; let cut = 0;
  if (Number(percent) > 0) for (const one of several) { const less = cutOf(one.total, { percent }); cut += less; one.total -= less; one.percent = percent; }
  const all = lines.reduce((n, one) => n + one.total, 0), want = own && all ? giftHere() : undefined, gift = want && { ...want, cents: Math.min(all, want.off ?? 0) };
  const sum = sumOf({ lines: lines.map((one) => ({ id: one.id, count: one.qty, price: one.variant.price!, tax: one.variant.tax, ...(one.percent ? { off: { percent: one.percent } } : {}) })), ...(gift?.cents ? { off: { cents: gift.cents } } : {}), taxIn });
  return { lines, gone, count: countOf(lines), sum, goods: all, saved: lines.reduce((n, one) => n + one.before - one.total, 0), ready: lines.length > 0 && !gone.length && lines.every((one) => one.ok), taxed: taxIn ? 0 : sum.tax, cut, ...(again ? { again } : {}), ...(gift ? { gift } : {}) };
}
/** What they said yes to, in one word: when any of it changed since, they are asked again. */
export const sealOf = (cart: CartLine[] = shop().cart): string => { const { again, gift } = basketOf(cart); return `${writeCart(cart)}${again || gift ? `!${again ?? ""}!${gift?.id ?? ""}` : ""}`; };

export interface SharedLine { sku: string; qty: number }
/** Also sent to the browser. Never pass an unparsed fragment to the shop. */
export function readShare(hash: string, maxLines = 30, maxQty = 20): SharedLine[] {
  if (!hash.startsWith("#gio=") || hash.length > 4096) return [];
  const lines = new Map<string, number>();
  for (const piece of hash.slice(5).split(",")) {
    const match = /^([A-Za-z0-9][A-Za-z0-9._-]{0,39})(?:~([1-9][0-9]*))?$/.exec(piece.replace(/%7e/gi, "~"));
    if (!match) continue;
    const sku = match[1]!, qty = Number(match[2] ?? 1);
    if (!Number.isSafeInteger(qty) || (!lines.has(sku) && lines.size >= maxLines)) continue;
    lines.set(sku, Math.min(maxQty, qty + (lines.get(sku) ?? 0)));
  }
  return [...lines].map(([sku, qty]) => ({ sku, qty }));
}
/** Ambiguous codes are not a way to choose a variant. */
export function byCode() {
  const codes = new Map<string, Variant | undefined>();
  for (const p of shop().goods.products) for (const v of p.variants)
    if (v.code) codes.set(v.code, codes.has(v.code) ? undefined : v);
  return codes;
}
export function shareOf(basket: Basket) {
  if (!basket.lines.length || basket.gone.length) return;
  const codes = byCode();
  if (basket.lines.some(({ variant }) => codes.get(variant.code) !== variant || readShare("#gio=" + variant.code)[0]?.sku !== variant.code)) return;
  return "#gio=" + basket.lines.map(({ variant, qty }) => variant.code + "~" + qty).join(",");
}
/** Recheck every line on adoption. Partial replacements must not erase an existing cart. */
export function acceptShare(form: URLSearchParams, had: CartLine[], replace: boolean): Put {
  const skus = form.getAll("sku"), quantities = form.getAll("qty"), ids = form.getAll("id"), codes = byCode();
  if (!skus.length || skus.length > MOST_LINES || new Set(skus).size !== skus.length || skus.length !== quantities.length || ids.length !== skus.length)
    return { cart: had, why: "gone" };
  let cart = replace ? [] : had;
  for (const [i, sku] of skus.entries()) {
    const found = codes.get(sku), qty = Number(quantities[i]);
    if (!found || found.id !== ids[i] || readShare("#gio=" + sku)[0]?.sku !== sku || !Number.isInteger(qty) || qty < 1 || qty > MOST)
      return { cart: had, why: "gone" };
    const result = putIn(cart, found, found.id, qty);
    if (result.why) return { ...result, cart: had };
    cart = result.cart;
  }
  return { cart };
}
