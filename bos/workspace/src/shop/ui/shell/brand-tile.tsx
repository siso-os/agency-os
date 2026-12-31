// origin: a partner's screen, taken over as code and set on the box.
import { cn } from "../kit/cn.ts";
export const BRAND_TILE = "grid place-items-center rounded-control border border-line bg-card px-2 text-[length:var(--text-xs-px)] font-semibold leading-tight text-ink no-underline";
type Props = { name: string; href?: string | null; className: string };
export function BrandTile({ name, href, className }: Props) {
  const face = <span className="text-center">{name}</span>;
  return href
    ? <a href={href} className={cn(BRAND_TILE, "hover:border-brand", className)} data-brand-tile>{face}</a>
    : <span className={cn(BRAND_TILE, className)} data-brand-tile>{face}</span>;
}
