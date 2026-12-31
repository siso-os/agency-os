// origin: a partner's screen, taken over as code and set on the box.
import { OptionTile } from "../../product/option-tile.tsx";
import { t } from "../../../lib/i18n.ts";
import { foreign } from "../../../lib/now.ts";
import type { BuyView } from "../product-data.ts";
import { BUY_FORM_ID } from "./buy.tsx";
const rowOf = (priced: boolean, photos: boolean) => priced
  ? photos ? "grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(100%,156px),1fr))]" : "grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(100%,104px),1fr))]"
  : photos ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-2 min-[480px]:grid-cols-3 min-[900px]:grid-cols-4";
export function Options({ view, chosen }: { view: BuyView; chosen: string | null }) {
  const { lang, product: p } = view;
  if (p.variants.length < 2) return null;
  const priced = p.variants.some((v) => v.price !== p.variants[0]!.price);
  const photos = p.variants.some((v) => v.photoAt >= 0);
  if (!view.firstBuy) {
    return (
      <div className="grid gap-2 px-4 md:px-5" data-section="options">
        <p className="m-0 mb-1 text-sm font-semibold">{p.choice || t(lang, "options")}</p>
        <ul className={`list-none ${rowOf(priced, photos)}`}>
          {p.variants.map((v) => <OptionTile key={v.id} lang={lang} option={v} photos={p.photos} priced={priced} choose={null} />)}
        </ul>
      </div>
    );
  }
  return (
    <div className="px-4 md:px-5" data-section="options">
      <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0" data-priced={priced || undefined}>
        <legend className="mb-2 p-0 text-sm font-semibold">
          {p.choice ? <span lang={foreign(lang)}>{p.choice}</span> : t(lang, "chooseOption")}
          <Chosen view={view} chosen={chosen} />
        </legend>
        <div className={rowOf(priced, photos)}>
          {p.variants.map((v) => (
            <OptionTile key={v.id} lang={lang} option={v} photos={p.photos} priced={priced}
              choose={{ form: BUY_FORM_ID, checked: v.id === chosen }} />
          ))}
        </div>
      </fieldset>
    </div>
  );
}
export const Chosen = ({ view, chosen }: { view: BuyView; chosen: string | null }) => <span className="ml-2 font-normal text-mute" lang={foreign(view.lang)} data-part="chosen">{view.product.variants.find((v) => v.id === chosen)?.label}</span>;
