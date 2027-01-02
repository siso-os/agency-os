// origin: a partner's screen, taken over as code and set on the box.
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CSSProperties } from "react";
import { sizedFor, srcOf, widthsOf } from "../../../lib/images.ts";
import type { roomPicsFor } from "../../../lib/scenery.ts";
import type { Staged } from "../../../room.ts";
import type { Stand } from "../../../settings.ts";
import { Walls } from "../../home/room.tsx";
import { LampWash, LampShine } from "../../lamp-light.tsx";
import type { Lang } from "../../../lib/now.ts";
import { t } from "../../../lib/i18n.ts";
import { Photo } from "../../product/photo.tsx";
import { cn } from "../../kit/cn.ts";
import { Closeup } from "./closeup.tsx";
type Stage = Staged & { pics: NonNullable<ReturnType<typeof roomPicsFor>> };
type Props = { lang: Lang; id: string; name: string; photos: string[]; order: number[]; /** So many of them are seen; the rest belong to another option. */ shown: number; /** The first photo of each option. */ leads: ReadonlySet<number>; /** True when the active colour has no own photo yet and shows the family lead photo. */ fallback?: boolean; /** The room it opens in, if it belongs in one. */ staged?: Stage | null };
const CARD = "relative flex min-w-0 flex-col gap-3 rounded-card bg-card p-3 shadow-card md:p-4";
const ARROW = "absolute top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-card text-ink shadow-card hover:text-brand max-[899px]:hidden";
const FADE_PHONE = "max-[899px]:pr-10 max-[899px]:[mask-image:linear-gradient(to_right,var(--color-ink)_calc(100%-40px),transparent)]";
const FADE_LAPTOP = "min-[900px]:pr-10 min-[900px]:[mask-image:linear-gradient(to_right,var(--color-ink)_calc(100%-40px),transparent)]";
/** As wide as this, in centimetres, and on the wall: it hangs at a window and reaches down. Anything less hangs free above what stands below. */
const WINDOW = 120;
/** The thing itself in its room: on the worktop or the floor, flat on the table, on the wall, or from the ceiling. */
function Standing({ spot, scene, stand, alt, eager }: Pick<Stage, "spot" | "scene"> & { stand: Stand; alt: string; eager: boolean }) {
  const src = srcOf(stand.alone)!, lies = spot.wall && (spot.y ?? 100) <= 2, how = spot.hangs ? "hangs" : stand.flat ? "flat" : lies ? "lies" : spot.wall ? ((stand.wide ?? 0) > WINDOW ? "window" : "wall") : scene.worktop ? "worktop" : "floor";
  return (
    <span className="st-thing" data-how={how} style={{ "--shape": stand.shape, "--alone": `url("${sizedFor(src, 1)}")` } as CSSProperties}>
      {stand.light && <LampWash light={stand.light} />}
      <img src={src} srcSet={widthsOf(src)} sizes="(min-width: 900px) 620px, 90vw" alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" />
      {stand.light && <LampShine light={stand.light} />}
    </span>
  );
}
export function PhotoNote({ lang, fallback }: { lang: Lang; fallback: boolean }) {
  return (
    <p className="m-0 text-xs font-medium text-mute empty:hidden" data-part="photo-note" data-photo-fallback={fallback ? "true" : undefined}>
      {fallback ? t(lang, "familyPhotoFallback") : null}
    </p>
  );
}
export function Gallery({ lang, id, name, photos, order, shown, leads, fallback = false, staged }: Props) {
  if (!photos.length) {
    return (
      <div className={CARD} data-section="gallery">
        <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-control bg-well" data-gallery><Photo photo={null} of={{ id, name }} alt="" className="h-full max-w-[420px] pb-8" /><span className="absolute bottom-3 left-4 text-sm text-mute">{t(lang, "noPhoto")}</span></div>
        <PhotoNote lang={lang} fallback={false} />
      </div>
    );
  }
  const many = order.length > 1, tall = (staged?.of.get(order[0]!)?.shape ?? 1) < 0.7, place = (i: number, n: number) => ({ "data-i": i, "data-lead": leads.has(i) || undefined, hidden: n >= shown });
  return (
    <div className={CARD} data-section="gallery">
      {staged && <div aria-hidden="true" className="st-ground"><div><Walls pics={{ day: staged.pics.day, own: staged.pics.own }} wide /></div></div>}
      <div className="relative">
        <ul data-gallery data-tall={tall || undefined} aria-label={t(lang, "photos")}
          className="m-0 grid list-none snap-x snap-mandatory auto-cols-[100%] grid-flow-col overflow-x-auto rounded-control p-0 [scrollbar-width:none]">
          {order.map((i, n) => (
            <li key={i} id={`photo-${i + 1}`} className="aspect-[4/3] max-h-[280px] snap-center overflow-hidden min-[900px]:aspect-[7/6] min-[900px]:max-h-none" {...place(i, n)}>
              <a href={srcOf(photos[i])} data-closeup className="block size-full cursor-zoom-in">
                {staged?.of.has(i)
                  ? <Standing spot={staged.spot} scene={staged.scene} stand={staged.of.get(i)!} alt={t(lang, "photoOf", { n: i + 1, name })} eager={n === 0} />
                  : <Photo photo={photos[i]} sizes="(min-width: 1024px) 560px, 100vw" alt={t(lang, "photoOf", { n: i + 1, name })} eager={n === 0} className="p-[6%]" />}
              </a>
            </li>
          ))}
        </ul>
        {many && (
          <>
            <button type="button" hidden className={cn(ARROW, "left-2")} aria-label={t(lang, "prevPhoto")} data-gallery-prev><ChevronLeft aria-hidden="true" className="size-5" /></button>
            <button type="button" hidden className={cn(ARROW, "right-2")} aria-label={t(lang, "nextPhoto")} data-gallery-next><ChevronRight aria-hidden="true" className="size-5" /></button>
            <p className="pointer-events-none absolute bottom-2 right-2 m-0 rounded-full bg-card/90 px-2.5 py-0.5 text-xs font-semibold tabular-nums shadow-card" aria-hidden="true">
              <span data-gallery-at>1</span>/<span data-gallery-of>{shown}</span>
            </p>
          </>
        )}
      </div>
      <PhotoNote lang={lang} fallback={fallback} />
      {many && (
        <ul className={cn("m-0 flex list-none gap-2 overflow-x-auto p-0 pb-1 [scrollbar-width:none]",
          shown > 5 && FADE_PHONE, shown > 9 && FADE_LAPTOP)} data-thumbs>
          {order.map((i, n) => (
            <li key={i} className="w-11 flex-none min-[900px]:w-15" {...place(i, n)}>
              <a href={`#photo-${i + 1}`} data-thumb={i} aria-current={n === 0 || undefined} aria-label={t(lang, "photo", { n: i + 1 })}
                className="block aspect-square overflow-hidden rounded-control bg-well transition-shadow hover:shadow-[inset_0_0_0_1.5px_var(--color-line-strong)] aria-[current=true]:shadow-[inset_0_0_0_1.5px_var(--color-brand)]">
                <Photo photo={photos[i]} sizes="72px" alt="" className="p-1" />
              </a>
            </li>
          ))}
        </ul>
      )}
      <Closeup lang={lang} />
    </div>
  );
}
