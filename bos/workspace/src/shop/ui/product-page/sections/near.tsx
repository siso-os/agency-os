// origin: siso build. A thing seen close: its photo stays where it is while one scrolls, goes to one part of it after another, and there a picture of that
// part opens like a lens. All of it is a stylesheet (`.nr-` in `shop.css`): no script, and where a browser cannot, or somebody wants no movement, the
// pictures lie side by side with their words below them.
import type { CSSProperties } from "react";
import { widthsOf, srcOf } from "../../../lib/images.ts";
import { t } from "../../../lib/i18n.ts";
import { own, shop } from "../../../lib/now.ts";
import { MOST_CLOSE, nearOf } from "../../../near.ts";
import { Photo } from "../../product/photo.tsx";
import { chosenVariant, type ProductView } from "../product-data.ts";

const vars = (all: Record<`--${string}`, string | number>) => all as CSSProperties;
/** So that this point of the photo stands in the middle, so many times larger. */
const lookAt = ([x, y, near]: readonly [number, number, number]) => `translate(${50 - x * near}%, ${50 - y * near}%) scale(${near})`;
const WHOLE = "translate(0%, 0%) scale(1)", SIZES = "(min-width: 900px) 700px, 60vw";

export function Near({ view, chosen }: { view: ProductView; chosen: ProductView["firstBuy"] }) {
  const { lang, product: p } = view, found = nearOf(shop().set.close, p, chosenVariant(view, chosen)?.id);
  if (!found) return null;
  const { parts, photo, label } = found, ways = Object.fromEntries(Array.from({ length: MOST_CLOSE }, (_, n) => [`--at-${n + 1}`, parts[n]?.at ? lookAt(parts[n].at) : WHOLE]));
  return (
    <section className="wrap mt-3 min-[900px]:mt-4" aria-labelledby="h-near" data-section="near">
      <div className="nr rounded-card bg-card shadow-card">
        <ol className="nr-steps" style={vars({ "--n": parts.length + 1, ...ways })}>
          <li className="nr-step">
            <div className="nr-pic nr-whole" aria-hidden="true">
              <div className="nr-photo"><Photo photo={photo} alt="" sizes={SIZES} /></div>
              {parts.map((one, n) => one.at && <a key={n} href={`#near-${n + 1}`} tabIndex={-1} className="nr-dot" style={{ left: `${one.at[0]}%`, top: `${one.at[1]}%` }}><i /></a>)}
            </div>
            <div className="nr-say nr-first">
              <h2 id="h-near" className="m-0 font-display text-2xl font-bold leading-tight text-ink lg:text-4xl">{t(lang, "nearTitle")}</h2>
              {label && <p className="m-0 text-sm text-mute">{t(lang, "nearOf", { what: label })}</p>}
              <ul className="nr-list">{parts.map((one, n) => <li key={n}><a href={`#near-${n + 1}`} className="text-ink hover:text-brand">{own(one.title, lang)}</a></li>)}</ul>
            </div>
          </li>
          {parts.map((one, n) => {
            const src = srcOf(one.pic)!;
            return (
              <li key={n} className="nr-step" style={vars({ "--mine": `--nr-${n + 1}`, "--next": `--nr-${n + 2}` })}>
                <div className="nr-pic nr-lens"><img src={src} srcSet={widthsOf(src)} sizes={SIZES} alt={own(one.title, lang)} loading="lazy" decoding="async" /></div>
                <div className="nr-say" id={`near-${n + 1}`}>
                  <h3 className="m-0 font-display text-lg font-bold leading-tight text-ink">{own(one.title, lang)}</h3>
                  {one.line && <p className="m-0 text-base text-mute">{own(one.line, lang)}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
