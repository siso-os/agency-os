// origin: siso build. What the shop says about bringing it: which ways there are, what each costs for this basket, and when it arrives. The
// page and the order both ask here, so a shopper never reads one price and pays another.
import { normalizeLocaleTag, type LocaleCode } from "../../base/kind.ts";
import { money, t } from "./i18n.ts";
import { own, shop, type Lang } from "./now.ts";
import type { Way } from "../settings.ts";

const areaHere = () => { const { set, area } = shop(); return set.areas?.[area]?.id; };
/** The ways to bring it where this shopper is. */
export const waysHere = (area = areaHere()): Way[] => (shop().set.ways ?? []).filter((one) => !one.off && (!one.areas?.length || !area || one.areas.includes(area)));
/** In cents. Nothing: the shop says it when it confirms. */
export const costOf = (way: Way, total: number): number | undefined => (way.pickup ? 0 : way.free !== undefined && total >= way.free ? 0 : way.price);
export const costWords = (lang: Lang, way: Way, total: number): string => { const cost = costOf(way, total); return cost === undefined ? t(lang, "feeLater") : cost ? money(lang, cost) : t(lang, "free"); };

/** What bringing this basket costs by the plain way to a door, before anybody chose one. */
export function feeOf(lang: Lang, total: number): { cost?: number; words: string } | null {
  const ways = waysHere(), way = ways.find((one) => !one.pickup) ?? ways[0];
  return way ? { cost: costOf(way, total), words: costWords(lang, way, total) } : null;
}
export type Promise_ = { line: string; note: string | null; free: boolean };
/** One line on a product or in the basket: the plain way to a door, or fetching it where nothing is brought. */
export function deliveryLine(lang: Lang, total: number): Promise_ | null {
  const ways = waysHere(), way = ways.find((one) => !one.pickup) ?? ways[0];
  if (!way) return null;
  const cost = costOf(way, total), from = way.free !== undefined && total < way.free ? t(lang, "freeFrom", { v: money(lang, way.free) }) : null;
  return { line: own(way.name, lang), note: cost === 0 ? t(lang, "free") : from ?? costWords(lang, way, total), free: cost === 0 };
}
/** How much is missing until it is brought for nothing, and how far along the basket is. */
export function toFree(total: number): { left: number; come: number } | null {
  const from = waysHere().flatMap((one) => (one.free !== undefined && !one.pickup ? [one.free] : [])).sort((a, z) => a - z)[0];
  return from && total > 0 && total < from ? { left: from - total, come: Math.min(100, Math.round((100 * total) / from)) } : null;
}
const DAY = 86_400_000;
const wall = (at: number, zone: string) => {
  const part = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(at).map((one) => [one.type, one.value]));
  return { hour: Number(part.hour), rest: part.weekday === "Sat" || part.weekday === "Sun" };
};
/** The days on which it comes when the order is confirmed today; after closing, or on a day off, it counts from the next working day. */
export function arrival(lang: LocaleCode, now: number, [first, last]: [number, number], closes: number, zone: string): { days: string; tomorrow: boolean } {
  const short = new Intl.DateTimeFormat(normalizeLocaleTag(lang), { timeZone: zone, weekday: "short", day: "numeric", month: "short" });
  const day = (at: number) => short.format(at);
  const late = wall(now, zone).hour >= closes, rest = wall(now, zone).rest;
  const after = (n: number) => { let at = now + (late ? DAY : 0), left = n; while (wall(at, zone).rest) at += DAY; while (left > 0) { at += DAY; if (!wall(at, zone).rest) left -= 1; } return day(at); };
  return { days: first === last ? after(first) : `${after(first)} – ${after(last)}`, tomorrow: late || rest };
}
