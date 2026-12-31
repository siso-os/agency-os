// origin: a partner's screen, taken over as code and set on the box.
import { ChevronLeft, ChevronRight } from "lucide-react";
import { srcOf } from "../../../lib/images.ts";
import type { Lang } from "../../../lib/now.ts";
import { t } from "../../../lib/i18n.ts";
import { Photo } from "../../product/photo.tsx";
import { cn } from "../../kit/cn.ts";
import { Closeup } from "./closeup.tsx";
type Props = { lang: Lang; id: string; name: string; photos: string[]; order: number[] };
const CARD = "relative flex min-w-0 flex-col gap-3 rounded-card bg-card p-3 shadow-card md:p-4";
const ARROW = "absolute top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-card text-ink shadow-card hover:text-brand max-[899px]:hidden";
const FADE_PHONE = "max-[899px]:pr-10 max-[899px]:[mask-image:linear-gradient(to_right,var(--color-ink)_calc(100%-40px),transparent)]";
const FADE_LAPTOP = "min-[900px]:pr-10 min-[900px]:[mask-image:linear-gradient(to_right,var(--color-ink)_calc(100%-40px),transparent)]";
export function Gallery({ lang, id, name, photos, order }: Props) {
  if (!photos.length) {
    return (
      <div className={CARD} data-section="gallery">
        <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-control bg-well" data-gallery><Photo photo={null} of={{ id, name }} alt="" className="h-full max-w-[420px] pb-8" /><span className="absolute bottom-3 left-4 text-sm text-mute">{t(lang, "noPhoto")}</span></div>
      </div>
    );
  }
  const many = order.length > 1;
  return (
    <div className={CARD} data-section="gallery">
      <div className="relative">
        <ul data-gallery aria-label={t(lang, "photos")}
          className="m-0 grid list-none snap-x snap-mandatory auto-cols-[100%] grid-flow-col overflow-x-auto rounded-control p-0 [scrollbar-width:none]">
          {order.map((i, n) => (
            <li key={i} id={`photo-${i + 1}`} className="aspect-[4/3] max-h-[280px] snap-center overflow-hidden min-[900px]:aspect-[7/6] min-[900px]:max-h-none" data-i={i}>
              <a href={srcOf(photos[i])} data-closeup className="block size-full cursor-zoom-in">
                <Photo photo={photos[i]} sizes="(min-width: 1024px) 560px, 100vw" alt={t(lang, "photoOf", { n: i + 1, name })} eager={n === 0} className="p-[6%]" />
              </a>
            </li>
          ))}
        </ul>
        {many && (
          <>
            <button type="button" hidden className={cn(ARROW, "left-2")} aria-label={t(lang, "prevPhoto")} data-gallery-prev><ChevronLeft aria-hidden="true" className="size-5" /></button>
            <button type="button" hidden className={cn(ARROW, "right-2")} aria-label={t(lang, "nextPhoto")} data-gallery-next><ChevronRight aria-hidden="true" className="size-5" /></button>
            <p className="pointer-events-none absolute bottom-2 right-2 m-0 rounded-full bg-card/90 px-2.5 py-0.5 text-xs font-semibold tabular-nums shadow-card" aria-hidden="true">
              <span data-gallery-at>1</span>/{order.length}
            </p>
          </>
        )}
      </div>
      {many && (
        <ul className={cn("m-0 flex list-none gap-2 overflow-x-auto p-0 pb-1 [scrollbar-width:none]",
          order.length > 5 && FADE_PHONE, order.length > 9 && FADE_LAPTOP)} data-thumbs>
          {order.map((i, n) => (
            <li key={i} className="w-11 flex-none min-[900px]:w-15">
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
