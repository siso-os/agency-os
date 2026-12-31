// origin: a partner's screen, taken over as code and set on the box.
import { t } from "../../../lib/i18n.ts";
import { ProductCard } from "../../cards/product-card.tsx";
import { SeeAll } from "../../kit/see-all.tsx";
import type { ProductView } from "../product-data.ts";
const RAIL = "m-0 flex list-none snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] max-[1023px]:[mask-image:linear-gradient(to_right,var(--color-ink)_calc(100%-20px),transparent)] md:scroll-px-5 md:px-5 min-[1024px]:grid min-[1024px]:grid-cols-5 min-[1024px]:gap-3 min-[1024px]:overflow-visible";
const CARD = "w-40 flex-none snap-start min-[600px]:w-48 min-[1024px]:w-auto min-[1024px]:[&:nth-child(n+6)]:hidden";
export function Related({ view }: { view: ProductView }) {
  const r = view.related;
  if (!r.cards.length) return null;
  const variant = view.card;
  return (
    <section className="wrap mt-3 min-[900px]:mt-4" aria-labelledby="h-related" data-section="related">
      <div className="rounded-card bg-card pb-3 pt-4 shadow-card md:pb-4 md:pt-5">
        <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-2 px-4 md:px-5">
          <h2 id="h-related" className="m-0 font-display text-base leading-tight lg:text-xl">{t(view.lang, "relatedTitle")}</h2>
          {r.href && <SeeAll href={r.href} className="-mr-1">{t(view.lang, "viewAll")}<span className="sr-only"> {r.label}</span></SeeAll>}
        </div>
        <ul className={RAIL} data-related-rail>
          {r.cards.map((c) => <li key={c.id} className={CARD}><ProductCard lang={view.lang} product={c} variant={variant} /></li>)}
        </ul>
      </div>
    </section>
  );
}
