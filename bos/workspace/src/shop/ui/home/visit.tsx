// origin: siso build. The shops one can walk into: the front of each in the light there is there now, whether its doors are open, and the way to it.
import { MapPin, Phone } from "lucide-react";
import { t } from "../../lib/i18n.ts";
import { foreign, type Lang } from "../../lib/now.ts";
import type { visitsOf } from "../../lib/shell.ts";
import { Photo } from "../product/photo.tsx";
import { dial } from "../shell/header-menus.tsx";

const BTN = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-tint text-sm font-semibold text-brand no-underline hover:brightness-95";
export function Visit({ lang, places }: { lang: Lang; places: ReturnType<typeof visitsOf> }) {
  if (!places.length) return null;
  return (
    <section aria-labelledby="h-visit" className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="visit">
      <h2 id="h-visit" className="m-0 mb-3 font-display text-lg font-semibold leading-tight text-ink lg:mb-4 lg:text-2xl">{t(lang, "visitTitle")}</h2>
      <ul className="sh-visit m-0 list-none p-0" data-n={Math.min(3, places.length)}>
        {places.map((one) => (
          <li key={one.id} className="sh-visit-card rounded-block bg-card shadow-card">
            <ShopFront pictures={one.pictures} open={one.open} sizes="(min-width: 1024px) 640px, 100vw" />
            <div className="flex items-center gap-3 px-4 py-3 md:px-5 md:py-4">
              <div className="min-w-0 flex-1">
                <h3 className="m-0 font-display text-base font-semibold leading-snug text-ink lg:text-lg" lang={foreign(lang)}>{one.label}</h3>
                <p className="m-0 text-[length:var(--text-sm-px)] leading-snug text-mute">{one.address}</p>
              </div>
              {one.phone && <a className={`${BTN} size-11 flex-none`} href={`tel:${dial(one.phone)}`} aria-label={`${t(lang, "callUs")}: ${one.label}, ${one.phone}`}><Phone aria-hidden="true" className="size-5" /></a>}
              <a className={`${BTN} size-11 flex-none lg:w-auto lg:px-5`} href={one.map} rel="noopener" aria-label={`${t(lang, "directions")}: ${one.label}`}><MapPin aria-hidden="true" className="size-5" /><span className="hidden lg:inline">{t(lang, "directions")}</span></a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
/** The front of a shop. With a photo of both lights the other one comes up under the pointer. */
export function ShopFront({ pictures: [now, other], open, sizes }: { pictures: string[]; open: { open: boolean; said: string } | null; sizes: string }) {
  return (
    <div className="sh-front">
      {now && <Photo photo={now} fit="cover" alt="" sizes={sizes} />}
      {other && <span className="sh-front-other"><Photo photo={other} fit="cover" alt="" sizes={sizes} /></span>}
      {open && <p className="sh-front-open shadow-card" data-open={open.open || undefined}>{open.said}</p>}
    </div>
  );
}
