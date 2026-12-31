// origin: a partner's screen, taken over as code and set on the box.
import { offOf } from "../../../goods.ts";
import { money, t } from "../../../lib/i18n.ts";
import { Price } from "../../product/price.tsx";
import { chosenVariant, type BuyView } from "../product-data.ts";
export function PriceSection({ view, chosen }: { view: BuyView; chosen: string | null }) {
  const v = chosenVariant(view, chosen);
  const price = v ? v.price : view.product.price;
  const list = v ? v.was : view.product.was;
  const saved = price !== null && list !== null && list > price ? list - price : 0;
  return (
    <div className="px-4 md:px-5" data-section="price">
      <div className="grid min-h-24 content-center gap-1.5 rounded-card border border-tint-line bg-tint px-4 py-3.5" data-price-box data-part="price" aria-live="polite">
        <Price lang={view.lang} price={price} was={list} size="page" />
        {saved > 0 && (
          <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-mute" data-saved>
            <span className="rounded-tag bg-sale px-2 py-0.5 text-xs font-semibold text-on-brand" data-off>{t(view.lang, "off", { n: offOf(price, list) })}</span>
            <span>{t(view.lang, "saved")} <span className="whitespace-nowrap font-semibold tabular-nums text-ink">{money(view.lang, saved)}</span></span>
          </p>
        )}
      </div>
    </div>
  );
}
