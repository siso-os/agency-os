// origin: a partner's screen, taken over as code and set on the box.
import { ChevronDown } from "lucide-react";
import { t } from "../../lib/i18n.ts";
import { ProductCard } from "../cards/product-card.tsx";
import { GRID_GAP } from "../cards/card-look.ts";
import { cn } from "../kit/cn.ts";
import { seeAllArrow, seeAllClass } from "../kit/see-all.tsx";
import type { CardLook } from "../../settings.ts";
import type { ListView } from "./list-data.ts";
export const GRID = cn("m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] p-0 lg:grid-cols-(--cards-lg)", GRID_GAP);
export function CategoryGrid({ view, card }: { view: ListView; card: CardLook }) {
  const { lang, cards, count, more } = view;
  return (
    <section className="wrap mt-3 transition-opacity aria-busy:opacity-60" data-section="category-grid" data-part="list">
      <ul className={card === "row" ? "m-0 grid list-none p-0 md:grid-cols-2 md:gap-x-8" : GRID} data-grid>
        {cards.map((one, i) => <li key={one.id}><ProductCard lang={lang} product={one} variant={card} eager={i < 2} /></li>)}
      </ul>
      {!count && (
        <p className="m-0 py-10 text-center text-mute">
          {t(lang, "noMatch")} <a href={view.clear} data-ask className="inline-flex min-h-11 items-center px-1 font-semibold text-brand underline underline-offset-4">{t(lang, "clearFilters")}</a>
        </p>
      )}
      {count > 0 && <div className="mt-6 flex flex-col items-center gap-3">
        <p className="m-0 text-sm text-mute" role="status">{more ? t(lang, "seenOf", { x: cards.length, n: count }) : t(lang, "seenAll", { n: count })}</p>
        <span aria-hidden="true" className="block h-1 w-40 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.round((100 * cards.length) / count)}%` }} /></span>
        {more && <a href={more.href} data-ask data-more className={seeAllClass({ loud: true })}>
          {t(lang, "moreN", { n: more.n })}<span aria-hidden="true" className={seeAllArrow({ loud: true })}><ChevronDown className="size-4" strokeWidth={2.5} /></span>
        </a>}
      </div>}
    </section>
  );
}
