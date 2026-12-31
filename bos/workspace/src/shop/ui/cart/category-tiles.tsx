// origin: a partner's screen, taken over as code and set on the box. The categories as real-photo tiles: five a row on a phone and up to ten on a laptop.
import { cn } from "../kit/cn.ts";
import { srcOf } from "../../lib/images.ts";
import { groupHref, inGroup, photoOf } from "../../lib/shell.ts";
import { foreignShelf, shop, type Lang } from "../../lib/now.ts";
import { Photo } from "../product/photo.tsx";
export type Tile = { label: string; href: string; photo: string | null };
export const launcherTiles = (lang: Lang): Tile[] => shop().goods.groups.filter((one) => !one.parent).slice(0, 10).map((one) => ({ label: one.name, href: groupHref(lang, one), photo: photoOf(inGroup(one)) }));
const DESK_COLS: Record<number, string> = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6", 7: "lg:grid-cols-7", 8: "lg:grid-cols-8", 9: "lg:grid-cols-9", 10: "lg:grid-cols-10" };
export function CategoryTiles({ lang, label, tiles, className, section }: { lang: Lang; label: string; tiles: Tile[]; className: string; section: string }) {
  if (tiles.length < 2) return null;
  const cols = DESK_COLS[Math.min(10, Math.max(2, tiles.length))] ?? "lg:grid-cols-10";
  return (
    <nav aria-label={label} className={className} data-section={section}>
      <ul className={cn("m-0 grid list-none grid-cols-5 gap-x-2 gap-y-3 rounded-block bg-card p-3 shadow-card lg:gap-x-3 lg:p-4", cols)}>
        {tiles.map((c) => {
          const hasPhoto = !!srcOf(c.photo);
          return (
            <li key={c.href} className="min-w-0">
              <a href={c.href} className="group/tile flex flex-col items-center gap-1.5 text-center text-[length:var(--text-xs-px)] font-semibold leading-tight text-ink no-underline transition-colors hover:text-brand">
                <span className="grid aspect-square w-full max-w-[104px] place-items-center overflow-hidden rounded-card bg-well p-1.5 transition-colors group-hover/tile:bg-tint">
                  {hasPhoto ? (
                    <Photo photo={c.photo} sizes="(min-width: 1024px) 104px, 64px" alt="" className="transition-[transform] duration-200 ease-out [@media(hover:hover)]:group-hover/tile:scale-105" />
                  ) : (
                    <span aria-hidden="true" className="font-display text-xl font-bold leading-none text-brand">{c.label.trim().slice(0, 1)}</span>
                  )}
                </span>
                <span className="-mx-0.5 line-clamp-3 [overflow-wrap:anywhere]" lang={foreignShelf(lang, c.label)}>{c.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
