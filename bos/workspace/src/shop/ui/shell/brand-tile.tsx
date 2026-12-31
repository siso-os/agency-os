// origin: a partner's screen, taken over as code and set on the box. A maker's tile: clean white card with the house's logo for that maker (`House.makes`) or a display-face wordmark.
import { makeKey, makeSize } from "../../../base/make.tsx";
import { shop } from "../../lib/now.ts";
import { cn } from "../kit/cn.ts";
export const BRAND_TILE = "grid place-items-center rounded-control border border-line bg-card px-3 text-[length:var(--text-sm-px)] font-display font-semibold leading-tight tracking-[-0.01em] text-ink no-underline transition-[border-color,box-shadow,transform] duration-150";
type Props = { name: string; href?: string | null; className: string };
export function BrandTile({ name, href, className }: Props) {
  const mark = shop().house.makes?.[makeKey(name)], size = mark ? makeSize(mark.wide) : null;
  const face = mark && size
    ? <img src={mark.url} width={Math.round(size.width * 1.9)} height={Math.round(size.height * 1.9)} alt={name} title={name} loading="lazy" decoding="async" draggable={false} className="max-h-[62%] max-w-[82%] object-contain mix-blend-multiply" />
    : <span className="truncate max-w-full text-center">{name}</span>;
  return href
    ? <a href={href} className={cn(BRAND_TILE, "hover:border-brand hover:shadow-card", className)} data-brand-tile>{face}</a>
    : <span className={cn(BRAND_TILE, className)} data-brand-tile>{face}</span>;
}
