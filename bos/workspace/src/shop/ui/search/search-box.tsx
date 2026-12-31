// origin: a partner's screen, taken over as code and set on the box.
import { ChevronRight, Search, X } from "lucide-react";
import { money, t } from "../../lib/i18n.ts";
import { foreign } from "../../lib/now.ts";
import type { CardProduct, ShellData } from "../../lib/shell.ts";
import { Photo } from "../product/photo.tsx";
import { offOf } from "../product/price.tsx";

export interface FoundShelf { id: string; label: string; href: string; photo: string | null }
export interface FoundBrand { name: string; n: number; href: string }

const LIST = "fixed inset-x-0 bottom-0 top-[var(--hd-h)] z-40 overflow-y-auto overscroll-contain bg-card text-ink lg:absolute lg:inset-x-auto lg:bottom-auto lg:left-0 lg:top-full lg:mt-2 lg:max-h-[70vh] lg:w-[min(720px,90vw)] lg:rounded-block lg:shadow-pop";
const FIELD = "min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-mute [&::-webkit-search-cancel-button]:appearance-none";
const HEAD_ = "m-0 px-4 pb-1 pt-3 text-xs font-semibold text-mute";
const HIT = "focus-visible:outline-offset-[-2px]";

export function SearchBox({ data, asked = "" }: { data: ShellData; asked?: string }) {
  const lang = data.lang;
  return (
    <div data-hd-search className="relative min-w-0 flex-1 lg:max-w-[640px]">
      <form action={data.searchAction} method="get" role="search" className="flex h-[44px] items-center overflow-hidden rounded-control bg-paper focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gold">
        <label className="sr-only" htmlFor="hd-q">{t(lang, "search")}</label>
        <input id="hd-q" name="q" type="search" placeholder={t(lang, "search")} defaultValue={asked} autoComplete="off" enterKeyHint="search" aria-controls="hd-list" aria-expanded="false"
          className={`peer h-full pl-3 pr-1 text-base lg:text-sm ${FIELD}`} />
        <button type="reset" aria-label={t(lang, "searchClear")} className="flex h-full w-[44px] min-w-[44px] shrink-0 items-center justify-center text-mute hover:text-brand peer-placeholder-shown:hidden" data-search-clear><X aria-hidden="true" className="size-5" /></button>
        <button type="submit" aria-label={t(lang, "search")} className="[display:grid] h-full w-12 shrink-0 place-items-center text-mute hover:text-brand"><Search aria-hidden="true" className="size-5" /></button>
      </form>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-search-live />
      <div id="hd-list" data-search-list hidden className={LIST}><Suggestions data={data} asked="" cards={[]} many={0} /></div>
    </div>
  );
}

/** Four shelves with their picture for the idle view: pictured ones first, then any remaining top shelves. */
function idleShelves(menu: ShellData["menu"]): FoundShelf[] {
  const withPic = menu.filter((one) => one.icon), rest = menu.filter((one) => !one.icon);
  return [...withPic, ...rest].slice(0, 4).map((one) => ({ id: one.id, label: one.label, href: one.href, photo: one.icon }));
}

/** What stands under the field: before typing, popular words and four shelves with pictures; while typing, up to six products, matching shelves and makers, and "See all N". */
export function Suggestions({ data, asked, cards, many, searchedAs, shelves = [], brands = [] }: { searchedAs?: string | null; data: ShellData; asked: string; cards: CardProduct[]; many: number; shelves?: FoundShelf[]; brands?: FoundBrand[] }) {
  const lang = data.lang, shownShelves = asked ? shelves : idleShelves(data.menu);
  const status = searchedAs
    ? `${t(lang, "searchedAs", { q: asked })} ${searchedAs}`
    : many > 0
      ? t(lang, "results", { q: asked, n: many })
      : t(lang, "searchNone", { q: asked });

  if (!asked) {
    return (
      <div data-part="suggest" className="pb-4">
        {data.popular.length > 0 && (
          <>
            <p className={HEAD_}>{t(lang, "searchPopular")}</p>
            <ul className="m-0 flex list-none flex-wrap gap-2 px-4 pt-1">
              {data.popular.map((one) => <li key={one.label}><a href={one.href} data-hit className={`inline-flex min-h-11 items-center rounded-full bg-tint px-4 text-sm font-semibold text-brand no-underline hover:bg-well ${HIT}`}>{one.label}</a></li>)}
            </ul>
          </>
        )}
        {shownShelves.length > 0 && (
          <>
            <p className={HEAD_}>{t(lang, "searchShelves")}</p>
            <ul className="m-0 grid list-none grid-cols-2 gap-2 px-4 pt-1 lg:grid-cols-4">
              {shownShelves.map((one) => (
                <li key={one.id}>
                  <a href={one.href} data-hit className={`flex min-h-14 items-center gap-2.5 rounded-control border border-line bg-paper p-1.5 text-sm font-semibold leading-tight text-ink no-underline hover:border-brand hover:bg-well ${HIT}`}>
                    <span className="[display:grid] size-10 shrink-0 place-items-center overflow-hidden rounded-sm bg-well">
                      {one.photo ? <Photo photo={one.photo} sizes="40px" alt="" className="p-0.5" /> : <Search aria-hidden="true" className="size-4 text-mute" />}
                    </span>
                    <span className="line-clamp-2 min-w-0">{one.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    );
  }

  return (
    <div data-part="suggest">
      <p className={HEAD_} data-search-status>{status}</p>
      {cards.length > 0 && (
        <ul className="m-0 list-none p-0">
          {cards.map((one) => {
            const off = offOf(one.price, one.was), saved = off >= 1 ? one.was! - one.price! : 0;
            return (
              <li key={one.id}>
                <a href={one.href} data-hit className={`flex min-h-16 items-center gap-3 px-4 py-2 text-ink no-underline hover:bg-well focus-visible:bg-well ${HIT}`}>
                  <span className="size-12 shrink-0 overflow-hidden rounded-control bg-well"><Photo photo={one.photo} sizes="48px" alt="" className="p-0.5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug" lang={foreign(lang)}>{one.name}</span>
                    {one.brand && <span className="block truncate text-xs text-mute">{one.brand}</span>}
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    {one.price === null ? (
                      <span className="text-sm font-semibold text-ink">{t(lang, "askPrice")}</span>
                    ) : saved > 0 ? (
                      <>
                        <span className="block text-sm font-semibold text-sale">{money(lang, one.price)}</span>
                        <span className="block text-xs text-mute"><span className="sr-only">{t(lang, "was")}: </span><s>{money(lang, one.was!)}</s> <span className="font-semibold text-sale">-{off}%</span></span>
                      </>
                    ) : (
                      <span className="text-sm font-semibold text-ink">{money(lang, one.price)}</span>
                    )}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {shownShelves.length > 0 && (
        <div className="border-t border-line pb-2">
          <p className={HEAD_}>{t(lang, "searchShelves")}</p>
          <ul className="m-0 flex list-none flex-wrap gap-2 px-4 pt-1">
            {shownShelves.map((one) => (
              <li key={one.id}>
                <a href={one.href} data-hit className={`inline-flex min-h-11 items-center gap-2 rounded-control border border-line bg-paper pl-1.5 pr-3 text-sm font-semibold text-ink no-underline hover:border-brand hover:bg-well ${HIT}`}>
                  <span className="[display:grid] size-8 shrink-0 place-items-center overflow-hidden rounded-sm bg-well">
                    {one.photo ? <Photo photo={one.photo} sizes="32px" alt="" className="p-0.5" /> : <Search aria-hidden="true" className="size-3.5 text-mute" />}
                  </span>
                  <span>{one.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {brands.length > 0 && (
        <div className="border-t border-line pb-3">
          <p className={HEAD_}>{t(lang, "brands")}</p>
          <ul className="m-0 flex list-none flex-wrap gap-2 px-4 pt-1">
            {brands.map((one) => (
              <li key={one.name}>
                <a href={one.href} data-hit className={`inline-flex min-h-11 items-center rounded-full bg-well px-3.5 text-sm font-semibold text-ink no-underline hover:bg-tint hover:text-brand ${HIT}`}>{one.name}</a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {many > cards.length && (
        <a href={`${data.searchAction}?q=${encodeURIComponent(asked)}`} data-hit className={`sticky bottom-0 flex min-h-12 items-center justify-center gap-1 border-t border-line bg-card px-4 text-sm font-semibold text-brand no-underline hover:bg-tint ${HIT}`}>{t(lang, "searchSeeAll", { n: many })}<ChevronRight aria-hidden="true" className="size-4" /></a>
      )}
    </div>
  );
}
