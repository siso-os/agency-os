// origin: a partner's screen, taken over as code and set on the box.
import { ChevronRight } from "lucide-react";
import { shelfText, t } from "../../../lib/i18n.ts";
import { foreign } from "../../../lib/now.ts";
import { StockState } from "../../product/stock-state.tsx";
import { Rated } from "./heard.tsx";
import { chosenVariant, type BuyView } from "../product-data.ts";
import { BrandTile } from "../../shell/brand-tile.tsx";
function NameWords({ name }: { name: string }) {
  return <>{name.split(/(\s+)/).map((w, i) => (/\p{L}-\p{L}/u.test(w) ? <span key={i} className="whitespace-nowrap">{w}</span> : w))}</>;
}
export function StateLine({ view, chosen }: { view: BuyView; chosen: string | null }) {
  const { lang, maker, product } = view, v = chosenVariant(view, chosen), state = v?.state ?? product.state, code = v?.code || (product.variants.length === 1 ? product.variants[0]!.code : "");
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1" data-part="state">
      {maker && <BrandTile name={maker.name} href={maker.href} className="h-11 max-w-[148px] min-w-[72px]" />}
      {maker && maker.count > 1 && (
        <a href={maker.href} className="inline-flex min-h-11 items-center gap-0.5 text-sm font-semibold text-brand no-underline hover:underline">
          {t(lang, "seeBrand", { n: maker.count })}<ChevronRight aria-hidden="true" className="size-4" />
        </a>
      )}
      {!maker && code && <span className="text-sm text-mute">{t(lang, "code")}: <span className="font-semibold text-ink">{code}</span></span>}
      <StockState lang={lang} state={state} large label={(v ?? product.variants.length === 1 ? shelfText(lang, v ?? product.variants[0]!) : undefined) ?? (state === "out" ? t(lang, "outNow") : undefined)} className="ml-auto" />
    </div>
  );
}
export function Title({ view, chosen }: { view: BuyView; chosen: string | null }) {
  const { lang, maker, product } = view, own = product.variants.find((one) => one.piece);
  return (
    <div className="grid gap-1.5 px-4 md:px-5" data-section="title">
      <StateLine view={view} chosen={chosen} />
      <h1 id="h-product" className="m-0 text-balance font-display text-xl leading-snug [overflow-wrap:anywhere]" lang={foreign(lang)}><NameWords name={product.name} /></h1>
      <Rated view={view} />
      {maker && <CodeLine view={view} chosen={chosen} />}
      {own && <p className="m-0 text-base text-ink" data-part="own">{[own.note, own.months && t(lang, "ownWarranty", { n: own.months })].filter(Boolean).join(" ")}</p>}
    </div>
  );
}
export function CodeLine({ view, chosen }: { view: BuyView; chosen: string | null }) {
  const v = chosenVariant(view, chosen), code = v?.code || (view.product.variants.length === 1 ? view.product.variants[0]!.code : "");
  return <p className="m-0 text-sm text-mute empty:hidden" data-part="code">{code && <>{t(view.lang, "code")}: <span className="font-semibold text-ink">{code}</span></>}</p>;
}
