// origin: a partner's screen, taken over as code and set on the box.
import { cn } from "../kit/cn.ts";
import { srcOf } from "../../lib/images.ts";
import { groupHref, inGroup, photoOf } from "../../lib/shell.ts";
import { foreign, shop, type Lang } from "../../lib/now.ts";
import { Photo } from "../product/photo.tsx";
export type Tile = { label: string; href: string; photo: string | null };
export const launcherTiles = (lang: Lang): Tile[] => shop().goods.groups.filter((one) => !one.parent).slice(0, 10).map((one) => ({ label: one.name, href: groupHref(lang, one), photo: photoOf(inGroup(one)) }));
export function CategoryTiles({ lang, label, tiles, className, section, hideOnDesk }: { lang: Lang; label: string; tiles: Tile[]; className: string; section: string; hideOnDesk?: boolean }) {
  return (
    <nav aria-label={label} className={cn(className, hideOnDesk && "sh-cats-no-desk")} data-section={section}>
      <ul className="sh-cats-list">
        {tiles.map((c) => {
          const hasPhoto = !!srcOf(c.photo);
          return (
            <li key={c.href}>
              <a href={c.href} className="sh-cat-chip">
                {hasPhoto ? (
                  <span className="sh-cat-badge" data-photo aria-hidden="true">
                    <Photo photo={c.photo} sizes="32px" alt="" />
                  </span>
                ) : (
                  <span aria-hidden="true" className="sh-cat-badge">{c.label.trim().slice(0, 1)}</span>
                )}
                <span lang={foreign(lang)}>{c.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
