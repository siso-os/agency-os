// origin: a partner's screen, taken over as code and set on the box.
import { ChevronDown } from "lucide-react";
import { t } from "../../../lib/i18n.ts";
import { foreign } from "../../../lib/now.ts";
import type { ProductView } from "../product-data.ts";
import { SectionHeading } from "./description.tsx";
export const SPECS_OPEN = 6;
const ROW = "odd:[&>*]:bg-well [&>th]:rounded-l-control [&>td]:rounded-r-control";
function Rows({ rows, lang }: { rows: ProductView["product"]["facts"]; lang: ProductView["lang"] }) {
  const vi = foreign(lang);
  return (
    <table className="w-full border-separate border-spacing-0 text-sm">
      <tbody>
        {rows.map((s) => (
          <tr key={s.label} className={ROW}>
            <th scope="row" className="w-2/5 px-3 py-2.5 text-left align-top font-normal text-mute" lang={vi}>{s.label}</th>
            <td className="whitespace-pre-line px-3 py-2.5 align-top [overflow-wrap:anywhere]" lang={vi}>{s.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export function Specs({ view }: { view: ProductView }) {
  const specs = view.product.facts;
  if (!specs.length) return null;
  const cut = Math.min(SPECS_OPEN, specs.length);
  return (
    <section className="min-w-0 rounded-card bg-card p-4 shadow-card md:p-5" aria-labelledby="h-specs" data-section="specs">
      <SectionHeading id="h-specs">{t(view.lang, "specs")}</SectionHeading>
      <Rows rows={specs.slice(0, cut)} lang={view.lang} />
      {cut < specs.length && (
        <details className="group/specs">
          <summary className="mt-3 flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 rounded-control bg-tint text-sm font-semibold text-brand hover:bg-well group-open/specs:hidden [&::-webkit-details-marker]:hidden">
            {t(view.lang, "specsMore", { n: specs.length })}<ChevronDown aria-hidden="true" className="size-4" />
          </summary>
          <Rows rows={specs.slice(cut)} lang={view.lang} />
        </details>
      )}
    </section>
  );
}
