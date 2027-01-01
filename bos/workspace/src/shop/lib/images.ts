// origin: a partner's screen, taken over as code and set on the box.
import type { Shot } from "../shots.ts";
import { shop } from "./now.ts";

/** The same picture in its other widths, where the shop says it has them. */
export function widthsOf(src: string | undefined): string | undefined {
  const { sizes = [] } = shop().set, at = src && /-(\d+)(\.\w+)$/.exec(src);
  return at && sizes.includes(Number(at[1])) ? sizes.map((one) => `${src.slice(0, at.index)}-${one}${at[2]} ${one}w`).join(", ") : undefined;
}
/** The smallest width of a picture that fills a box of so many pixels, for the places a `srcset` does not reach: a shape cut out in the style sheet. */
export function sizedFor(src: string, pixels: number): string {
  const sizes = [...(shop().set.sizes ?? [])].sort((a, b) => a - b), at = /-(\d+)(\.\w+)$/.exec(src); if (!at || !sizes.includes(Number(at[1]))) return src;
  return `${src.slice(0, at.index)}-${sizes.find((one) => one >= pixels) ?? sizes.at(-1)}${at[2]}`;
}
/** Pictures are kept as they were handed in, one size each; the box they stand in keeps its room by its own shape. */
export const srcOf = (ref: string | null | undefined): string | undefined => (ref ? shop().pic(ref) : undefined);
/** All a page needs of a picture: where it is, in which widths, and the one colour it stands on. */
export function shotOf(ref: string | null | undefined): { src: string; set?: string; ground?: string; scene?: true | "near" } | undefined {
  const shot: Shot | undefined = ref ? shop().shot?.(ref) : undefined, src = shot?.src ?? srcOf(ref); if (!src) return undefined;
  const set = shot?.set?.map(([at, wide]) => `${at} ${wide}w`).join(", ") ?? widthsOf(src); return { src, ...(set ? { set } : {}), ...(shot?.ground ? { ground: shot.ground } : {}), ...(shot?.scene ? { scene: shot.scene } : {}) };
}
