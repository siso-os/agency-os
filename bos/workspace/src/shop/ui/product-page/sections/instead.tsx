// origin: a partner's screen, taken over as code and set on the box.
import { ChevronRight } from "lucide-react";
import { money, t } from "../../../lib/i18n.ts";
import { foreign } from "../../../lib/now.ts";
import { SeeAll } from "../../kit/see-all.tsx";
import { Photo } from "../../product/photo.tsx";
import type { ProductView } from "../product-data.ts";
function Gap({ view, price }: { view: ProductView; price: number | null }) {
  if (price === null || view.product.price === null) return null;
  const g = price - view.product.price;
  const { lang } = view;
  return <span className="text-xs text-mute">{g === 0 ? t(lang, "sameAsThis") : t(lang, g < 0 ? "less" : "dearer", { v: money(lang, Math.abs(g)) })}</span>;
}
export function Instead({ view }: { view: ProductView }) {
  if (!view.instead.length) return null;
  return (
    <section className="border-t border-line px-4 pt-4 md:px-5" aria-labelledby="h-instead" data-section="instead">
      <h2 id="h-instead" className="m-0 text-base font-semibold leading-tight">{t(view.lang, "insteadTitle")}</h2>
      <ul className="m-0 mt-2 grid list-none p-0">
        {view.instead.map((c) => (
          <li key={c.id}>
            <a href={c.href} className="-mx-2 flex min-h-20 items-center gap-3 rounded-control px-2 py-2 no-underline hover:bg-tint">
              <span className="size-16 flex-none overflow-hidden rounded-control bg-well" data-photo><Photo of={c} photo={c.photo} sizes="64px" alt="" className="p-1" /></span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="line-clamp-2 text-sm leading-snug" lang={foreign(view.lang)}>{c.name}</span>
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-semibold tabular-nums">{c.price === null ? "" : money(view.lang, c.price)}</span>
                  <Gap view={view} price={c.price} />
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 flex-none text-mute" />
            </a>
          </li>
        ))}
      </ul>
      {view.insteadAll && <SeeAll href={view.insteadAll.href} className="-ml-1 justify-self-start">{t(view.lang, "insteadAll", { name: view.insteadAll.label })}</SeeAll>}
    </section>
  );
}
