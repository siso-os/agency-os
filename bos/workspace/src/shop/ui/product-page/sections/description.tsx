// origin: a partner's screen, taken over as code and set on the box.
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { t } from "../../../lib/i18n.ts";
import { foreign } from "../../../lib/now.ts";
import { Prose } from "../../kit/prose.tsx";
import type { ProductView } from "../product-data.ts";
import { Highlights } from "./highlights.tsx";
export function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className="mb-3 font-display text-base leading-tight md:mb-4 lg:text-xl">{children}</h2>;
}
export const hasWriteUp = (p: ProductView["about"]) => p.open.length > 0 || p.highlights.length > 0;
const FOLDED = "max-h-28 overflow-hidden [mask-image:linear-gradient(to_bottom,var(--color-ink)_35%,transparent)] group-has-[details[open]]/wu:max-h-none group-has-[details[open]]/wu:[mask-image:none]";
export function Description({ view }: { view: ProductView }) {
  const { open, more } = view.about;
  if (!hasWriteUp(view.about)) return null;
  const vi = foreign(view.lang);
  const folds = more.length > 0;
  return (
    <section className="group/wu flex min-w-0 flex-col max-[899px]:order-last rounded-card bg-card p-4 shadow-card md:p-5" aria-labelledby="h-description" data-section="description">
      <SectionHeading id="h-description">{t(view.lang, "description")}</SectionHeading>
      <Highlights lang={view.lang} title={t(view.lang, "highlights")} lines={view.about.highlights} />
      <div className={folds ? `[&_li]:text-pretty [&_p]:text-pretty ${FOLDED}` : "[&_li]:text-pretty [&_p]:text-pretty"} data-writeup-text>
        <Prose blocks={folds ? [...open, ...more] : open} lang={vi} />
      </div>
      {folds && (
        <details className="group/more pt-3" data-writeup-fold>
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 rounded-control bg-tint text-sm font-semibold text-brand hover:bg-well [&::-webkit-details-marker]:hidden">
            <span className="group-open/more:hidden">{t(view.lang, "readMore")}</span>
            <span className="hidden group-open/more:inline">{t(view.lang, "readLess")}</span>
            <ChevronDown aria-hidden="true" className="size-4 group-open/more:rotate-180" />
          </summary>
        </details>
      )}
    </section>
  );
}
