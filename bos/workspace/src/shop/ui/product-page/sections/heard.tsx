// origin: siso build. What people who bought it said: the stars of everybody who answered, the words that were read and stand here, and out loud how many do not.
import { Star } from "lucide-react";
import { dateFormat, numberFormat } from "@siso-blocks/bos/ui";
import { normalizeLocaleTag, type LocaleCode } from "../../../../base/kind.ts";
import type { Heard, Review } from "../../../../found/heard.ts";
import { srcOf } from "../../../lib/images.ts";
import { t } from "../../../lib/i18n.ts";
import { shop, type Lang } from "../../../lib/now.ts";
import type { BuyView } from "../product-data.ts";
import { SectionHeading } from "./description.tsx";
export const heardOf = (view: Pick<BuyView, "product">): Heard | undefined => shop().found?.heard.get(view.product.id);
const one = (lang: LocaleCode, stars: number) => numberFormat(normalizeLocaleTag(lang), { maximumFractionDigits: 1 }).format(stars);
function Stars({ lang, n, small }: { lang: Lang; n: number; small?: boolean }) {
  return <span className="inline-flex shrink-0 gap-0.5" role="img" aria-label={t(lang, "heardStars", { n: one(lang, n) })}>{[1, 2, 3, 4, 5].map((each) => <Star key={each} aria-hidden="true" strokeWidth={1.5} className={`${small ? "size-3.5" : "size-5"} ${each <= Math.round(n) ? "fill-ink text-ink" : "fill-transparent text-line-strong"}`} />)}</span>;
}
/** Under the name: how good it is said to be, and the way to what they wrote. */
export function Rated({ view }: { view: BuyView }) {
  const heard = heardOf(view);
  if (!heard) return null;
  return <a href="#heard" className="inline-flex min-h-11 items-center gap-2 justify-self-start text-sm text-ink no-underline hover:underline"><Stars lang={view.lang} n={heard.stars} small /><span className="font-semibold">{one(view.lang, heard.stars)}</span><span className="text-mute">{t(view.lang, "heardMany", { n: heard.n })}</span></a>;
}
function Said({ lang, said }: { lang: Lang; said: Review }) {
  const shots = said.photos.flatMap((ref) => srcOf(ref) ?? []);
  return (
    <li className="grid gap-2 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0">
      <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"><Stars lang={lang} n={said.score} small /><strong className="font-semibold">{said.who}</strong><span className="text-mute">{t(lang, "heardBought")}, {dateFormat(normalizeLocaleTag(lang), { day: "numeric", month: "long", year: "numeric", timeZone: shop().zone }).format(said.at)}</span></p>
      {said.words && <p className="m-0 max-w-[68ch] whitespace-pre-line text-pretty text-base [overflow-wrap:anywhere]">{said.words}</p>}
      {shots.length > 0 && <ul className="m-0 flex list-none flex-wrap gap-2 p-0">{shots.map((src) => <li key={src}><a href={src} className="block size-20 overflow-hidden rounded-control bg-well"><img src={src} alt={t(lang, "heardPhoto", { who: said.who })} loading="lazy" className="size-full object-cover" /></a></li>)}</ul>}
      {said.reply && <p className="m-0 max-w-[68ch] whitespace-pre-line pl-6 text-sm text-ink [overflow-wrap:anywhere]"><strong className="block font-semibold">{t(lang, "heardOurs")}</strong>{said.reply}</p>}
    </li>
  );
}
export function HeardSection({ view }: { view: BuyView }) {
  const heard = heardOf(view), { lang } = view;
  if (!heard) return null;
  const beside = [heard.waits && t(lang, "heardWaits", { n: heard.waits }), heard.held && t(lang, "heardHeld", { n: heard.held })].filter((said): said is string => !!said);
  return (
    <section id="heard" className="wrap mt-3 scroll-mt-[calc(var(--hd-h)+16px)] min-[900px]:mt-4" aria-labelledby="h-heard" data-section="heard">
      <div className="grid gap-5 rounded-card bg-card p-4 shadow-card md:p-5 min-[900px]:grid-cols-[14rem_minmax(0,1fr)] min-[900px]:gap-8">
        <div>
          <SectionHeading id="h-heard">{t(lang, "heardTitle")}</SectionHeading>
          <p className="m-0 flex items-center gap-3"><strong className="font-display text-3xl font-semibold">{one(lang, heard.stars)}</strong><Stars lang={lang} n={heard.stars} /></p>
          <p className="m-0 mt-1 text-sm text-mute">{t(lang, "heardMany", { n: heard.n })}</p>
          {beside.map((said) => <p key={said} className="m-0 text-sm text-mute">{said}</p>)}
        </div>
        {heard.shown.length > 0 && <ul className="m-0 min-w-0 list-none p-0">{heard.shown.slice(0, 20).map((each) => <Said key={each.order} lang={lang} said={each} />)}</ul>}
      </div>
    </section>
  );
}
