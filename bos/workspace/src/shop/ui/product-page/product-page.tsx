// origin: a partner's screen, taken over as code and set on the box. One thing for sale: its pictures, what it costs now, its options,
// whether it lies here, and what goes with it. Every option is drawn beforehand, so choosing one asks nobody anything.
import { ASK } from "../../ask/words.ts";
import { giftWords } from "../../gift.ts";
import { shop, href } from "../../lib/now.ts";
import { askHref } from "../ask/ask-page.tsx";
import { KeeperFace } from "../ask/counter.tsx";
import { AddedMoment } from "../cart/added-moment.tsx";
import { TermsList } from "../product/terms-list.tsx";
import { ShowroomCard } from "../product/showroom-card.tsx";
import { Breadcrumbs } from "../shell/breadcrumbs.tsx";
import { chosenVariant, galleryOrder, type ProductView } from "./product-data.ts";
import { Back } from "./sections/back.tsx";
import { Buy } from "./sections/buy.tsx";
import { Description, hasWriteUp } from "./sections/description.tsx";
import { HeardSection } from "./sections/heard.tsx";
import { Near } from "./sections/near.tsx";
import { Gallery, PhotoNote } from "./sections/gallery.tsx";
import { Instead } from "./sections/instead.tsx";
import { Chosen, Options } from "./sections/options.tsx";
import { PriceSection } from "./sections/price.tsx";
import { scenesOf } from "../home/home-data.ts";
import { InRoom } from "../home/room.tsx";
import { roomPicsFor } from "../../lib/scenery.ts";
import { roomsOfLineups } from "../../lineup.ts";
import { stagedIn } from "../../room.ts";
import { Related } from "./sections/related.tsx";
import { Specs } from "./sections/specs.tsx";
import { BarThing, StickyActions, StickyBuy } from "./sections/sticky-buy.tsx";
import { Stock } from "./sections/stock.tsx";
import { CodeLine, StateLine, Title } from "./sections/title.tsx";
import { mostShown } from "../../lib/cart.ts";
import { isColourFamily } from "../../colours.ts";
import { displayPhotosOf } from "../../goods.ts";
import { t } from "../../lib/i18n.ts";

export function ProductPage({ view }: { view: ProductView }) {
  const { lang, product: p } = view, chosen = isColourFamily(p) ? view.initialId : (view.firstBuy ?? view.initialId), many = p.variants.length > 1, order = galleryOrder(p, chosen), active = chosenVariant(view, chosen);
  // What belongs in a room with a photo opens there, large: the photo fills the page behind it, and the rest of the page lies on top.
  const found = stagedIn([...scenesOf(), ...roomsOfLineups(shop().set.lineups)], p), pics = found && roomPicsFor(found.scene), staged = found && pics ? { ...found, pics } : null;
  return (
    <div data-staged={staged ? "" : undefined}>
      <Breadcrumbs lang={lang} crumbs={view.crumbs} />
      <div className="wrap grid grid-cols-1 gap-3 pt-2 min-[900px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] min-[900px]:items-start min-[900px]:gap-4 min-[900px]:pt-3" data-top>
        <div className="contents min-[900px]:sticky min-[900px]:top-[calc(var(--hd-h)+16px)] min-[900px]:grid min-[900px]:min-w-0 min-[900px]:gap-4" data-left>
          <Gallery lang={lang} id={p.id} name={p.name} photos={p.photos} {...order} fallback={!!active?.photoFallback} staged={staged} />
          <InRoom lang={lang} product={p} row={chosenVariant(view, chosen)?.id} />
          {hasWriteUp(view.about) && <Description view={view} />}
        </div>
        <div className="grid min-w-0 content-start gap-3 min-[900px]:gap-4" data-right>
          <section className="buy grid min-w-0 content-start gap-3" aria-labelledby="h-product">
            <div className="grid min-w-0 gap-5 rounded-card bg-card py-4 shadow-card md:py-5" data-column>
              <Title view={view} chosen={chosen} />
              <PriceSection view={view} chosen={chosen} />
              <Options view={view} chosen={chosen} />
              <Stock view={view} chosen={chosen} />
              <Buy view={view} chosen={chosen} />
              <Back view={view} />
              <Instead view={view} />
              {shop().set.giftQuotes && <a className="mx-4 flex min-h-11 items-center text-sm font-semibold text-brand md:mx-5" href={href(lang, "quote") + "?mau=" + encodeURIComponent(p.slug)}>{giftWords[lang].title}</a>}
              {shop().set.ask && <a href={askHref(lang, p.id)} data-counter-open className="mx-4 flex min-h-11 items-center gap-2.5 text-sm font-semibold text-ink no-underline hover:text-brand md:mx-5"><KeeperFace className="flex-none" />{ASK[lang].linkOne}</a>}
            </div>
            <div className="flex min-w-0 flex-col gap-3" data-rail>
              {view.promises.length > 0 && <div id="terms" className="grid gap-2" data-section="terms"><h2 className="sr-only">{t(lang, "promises")}</h2><TermsList lang={lang} all={view.promises} total={p.price ?? 0} shell={view.shell} /></div>}
              <ShowroomCard shell={view.shell} />
            </div>
          </section>
          {p.facts.length > 0 && <Specs view={view} />}
        </div>
      </div>
      <Near view={view} chosen={chosen} />
      <HeardSection view={view} />
      <Related view={view} />
      <StickyBuy view={view} chosen={chosen} />
      <AddedMoment lang={lang} added={null} />
      {many && p.variants.map((v) => <template key={v.id} data-option-parts={v.id} data-photos={displayPhotosOf(v, p.photos.length).join(" ")} data-most={mostShown(v)}><OptionParts view={view} id={v.id} /></template>)}
    </div>
  );
}
/** What changes with the option: drawn once for each and put away, until somebody picks it. */
function OptionParts({ view, id }: { view: ProductView; id: string }) {
  const v = chosenVariant(view, id)!;
  return (
    <>
      <InRoom lang={view.lang} product={view.product} row={id} /><PhotoNote lang={view.lang} fallback={!!v.photoFallback} /><StateLine view={view} chosen={id} /><CodeLine view={view} chosen={id} /><PriceSection view={view} chosen={id} /><Chosen view={view} chosen={id} /><Stock view={view} chosen={id} /><Buy view={view} chosen={id} /><BarThing view={view} chosen={id} /><StickyActions view={view} chosen={id} />
    </>
  );
}
