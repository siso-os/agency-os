// origin: a partner's screen, taken over as code and set on the box.
import { isColourFamily } from "../../../colours.ts";
import { canBuy } from "../../../goods.ts";
import { OptionTile } from "../../product/option-tile.tsx";
import { t } from "../../../lib/i18n.ts";
import { foreign } from "../../../lib/now.ts";
import { cn } from "../../kit/cn.ts";
import type { BuyView } from "../product-data.ts";
import { BUY_FORM_ID } from "./buy.tsx";
const rowOf = (priced: boolean, photos: boolean) => priced
  ? photos ? "grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(100%,156px),1fr))]" : "grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(100%,104px),1fr))]"
  : photos ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-2 min-[480px]:grid-cols-3 min-[900px]:grid-cols-4";
export function Options({ view, chosen }: { view: BuyView; chosen: string | null }) {
  const { lang, product: p } = view;
  if (p.variants.length < 2) return null;
  if (isColourFamily(p)) {
    const active = p.variants.find((v) => v.id === chosen) ?? p.variants[0]!;
    return (
      <div className="px-4 md:px-5" data-section="options">
        <div className="grid min-w-0 gap-2.5">
          <p className="m-0 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
            <span>{t(lang, "colour")}</span>
            <Chosen view={view} chosen={active.id} />
          </p>
          <div role="group" aria-label={t(lang, "chooseColour")} data-colour-picker className="flex min-w-0 flex-wrap gap-2">
            {p.variants.map((v) => {
              const selected = v.id === active.id;
              const off = !canBuy(v);
              const statusHint = v.supply?.askDays !== undefined ? t(lang, "checkAvailability") : v.state === "out" ? t(lang, "stateOut") : null;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={selected}
                  data-colour-pick={v.id}
                  data-option={v.id}
                  data-state={v.state}
                  data-photo-fallback={v.photoFallback ? "true" : undefined}
                  className={cn(
                    "inline-flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-control border-2 border-line bg-well px-3 py-2 text-left text-sm font-semibold text-ink transition-colors hover:border-line-strong hover:bg-tint/60 aria-pressed:border-brand aria-pressed:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                    off && "text-mute",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0 rounded-full ring-1",
                      v.swatchLight ? "ring-line-strong" : "ring-ink/20",
                      !v.swatch && "bg-card",
                      off && "opacity-50",
                    )}
                    style={v.swatch ? { backgroundColor: v.swatch } : undefined}
                  />
                  <span className="truncate" lang={foreign(lang)}>{v.colour ?? v.label}</span>
                  {statusHint && <span className="shrink-0 text-xs font-normal text-mute" data-option-note>· {statusHint}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }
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
