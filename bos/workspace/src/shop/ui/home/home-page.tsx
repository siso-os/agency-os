// origin: a partner's screen, taken over as code and set on the box. The first page of the shop, part by part in the order its settings say.
import { Fragment } from "react";
import { t } from "../../lib/i18n.ts";
import { own, shop, shopName } from "../../lib/now.ts";
import { roomPicsFor } from "../../lib/scenery.ts";
import { visitsOf, type ShellData } from "../../lib/shell.ts";
import { roomOf } from "../../room.ts";
import type { HomePart, Scene } from "../../settings.ts";
import { CategoryTiles, launcherTiles } from "../cart/category-tiles.tsx";
import { AddedMoment } from "../cart/added-moment.tsx";
import { HomeMenu } from "../shell/category-menu.tsx";
import { cn } from "../kit/cn.ts";
import { brandTiles, dealsView, featuredProducts, heroOf, pairsView, panelsOf, partsOf, readyOf, scenesOf, seenCards, type RoomAsk } from "./home-data.ts";
import { WholeRooms } from "./ready.tsx";
import { Visit } from "./visit.tsx";
import { Room } from "./room.tsx";
import { Brands, DealBanner, Deals, Featured, Hero, Pair, Panels, Promises, Seen } from "./sections.tsx";
const BESIDE = 6;
const roomsOf = () => scenesOf().filter((one) => roomOf(shop().goods, one));
/** On a large window the first room opens the page from edge to edge, if it has a photo to fill it with. */
const opensWide = (scene: Scene | undefined) => !!scene && !!roomPicsFor(scene) && partsOf().includes("top") && roomsOf()[0]?.id === scene.id;
export function HomePage({ shell, ask }: { shell: ShellData; ask: RoomAsk }) {
  const { lang } = shell, parts = partsOf(), scenes = roomsOf(), [first, ...rest] = scenes, wide = opensWide(first), deals = dealsView(lang), pairs = pairsView(lang), rooms = parts.includes("top") ? rest : scenes;
  const hero = heroOf(lang), hasHeroArt = !!(hero.cover || hero.thing), hasMenu = shell.menu.length > 1, panels = panelsOf(lang, shell.promises);
  const hasBands = !!(deals && deals.tabs.length > 0) || rooms.length > 0 || pairs.length > 0;
  // Without a picture the words on top are short: beside the shelves there is room for goods, so something to buy is seen at once.
  const beside = parts.includes("top") && !first && !hasHeroArt && hasMenu, featured = !hasBands ? featuredProducts(lang, hasMenu ? 8 : 10) : beside ? featuredProducts(lang, 4) : [];
  const showDeskInline = parts.includes("top") && !first && !hasHeroArt && featured.length > 0;
  const showPromises = parts.includes("top") && shell.promises.length > 0;
  const draw: Record<HomePart, () => React.ReactNode> = {
    top: () => (
      <section aria-label={first ? own(first.title, lang) : shopName()} className={cn("wrap pt-3 lg:grid lg:gap-4 lg:pt-4", first || hasHeroArt ? "lg:items-stretch" : "sh-top-plain", hasMenu && "lg:grid-cols-[232px_minmax(0,1fr)]")} data-section="top" data-wide={wide ? "" : undefined}>
        {hasMenu && <HomeMenu data={shell} most={BESIDE} />}
        <div className={cn("min-w-0", showDeskInline && "sh-top-stack")}>
          {first ? <><h1 className="sr-only">{hero.title}</h1><Room lang={lang} scene={first} ask={ask} wide={wide} /></> : <Hero lang={lang} hero={hero} />}
          {showDeskInline && (
            <>
              {hasMenu && <CategoryTiles lang={lang} label={t(lang, "byGroup")} tiles={launcherTiles(lang)} className="min-w-0" section="tiles" />}
              <Featured lang={lang} products={featured} allHref={shell.allHref} wide={!hasMenu} />
            </>
          )}
        </div>
      </section>
    ),
    seen: () => <Seen lang={lang} cards={seenCards(lang)} />,
    banner: () => deals && deals.count > 1 && <DealBanner lang={lang} deals={deals} />,
    tiles: () => hasMenu && !showDeskInline && (
      <>
        <CategoryTiles lang={lang} label={t(lang, "byGroup")} tiles={launcherTiles(lang)} className="wrap mt-(--section) lg:mt-(--section-lg)" section="tiles" />
        {showPromises && <Promises lang={lang} items={shell.promises} />}
      </>
    ),
    deals: () => deals && deals.tabs.length > 0 && <Deals lang={lang} deals={deals} />,
    rooms: () => rooms.map((one: Scene) => <div key={one.id} className="wrap mt-(--section) lg:mt-(--section-lg)" data-section="rooms"><Room lang={lang} scene={one} ask={ask} late /></div>),
    ready: () => <WholeRooms lang={lang} rooms={readyOf(lang)} />,
    groups: () => pairs.length > 0
      ? pairs.map((one, i) => <Pair key={one[0]!.id} lang={lang} tabs={one} n={i} />)
      : !showDeskInline && featured.length > 0
        ? <div className="wrap mt-4" data-section="featured"><Featured lang={lang} products={featured} allHref={shell.allHref} wide /></div>
        : null,
    brands: () => (
      <>
        <Brands lang={lang} brands={brandTiles(lang)} shell={shell} />
        <Panels lang={lang} items={panels} />
      </>
    ),
    visit: () => <Visit lang={lang} places={visitsOf(lang)} />,
  };
  return (
    <div className="pb-(--section) lg:pb-(--section-lg)" data-home>
      {!parts.includes("top") && <h1 className="sr-only">{hero.title}</h1>}
      {parts.map((one) => <Fragment key={one}>{draw[one]()}</Fragment>)}
      {showPromises && (!parts.includes("tiles") || showDeskInline || !hasMenu) && <Promises lang={lang} items={shell.promises} />}
      <AddedMoment lang={lang} added={null} />
    </div>
  );
}
/** Only the room somebody changes something in. */
export function OneRoom({ shell, ask }: { shell: ShellData; ask: RoomAsk }) { const scene = scenesOf().find((one) => one.id === ask.room); return scene ? <Room lang={shell.lang} scene={scene} ask={ask} wide={opensWide(scene)} /> : null; }
