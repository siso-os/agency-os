// origin: a partner's screen, taken over as code and set on the box.
import { ChevronRight, Search, X } from "lucide-react";
import { money, t } from "../../lib/i18n.ts";
import { foreign } from "../../lib/now.ts";
import type { CardProduct, ShellData } from "../../lib/shell.ts";
import { Photo } from "../product/photo.tsx";
const LIST = "fixed inset-x-0 bottom-0 top-[var(--hd-h)] z-40 overflow-y-auto overscroll-contain bg-card text-ink lg:absolute lg:inset-x-auto lg:bottom-auto lg:left-0 lg:top-full lg:mt-2 lg:max-h-[70vh] lg:w-[min(720px,90vw)] lg:rounded-block lg:shadow-pop";
const FIELD = "min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-mute [&::-webkit-search-cancel-button]:appearance-none";
export function SearchBox({ data, asked = "" }: { data: ShellData; asked?: string }) {
  const lang = data.lang;
  return (
    <div data-hd-search className="relative min-w-0 flex-1 lg:max-w-[640px]">
      <form action={data.searchAction} method="get" role="search" className="flex h-[44px] items-center overflow-hidden rounded-control bg-paper focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gold">
        <label className="sr-only" htmlFor="hd-q">{t(lang, "search")}</label>
        <input id="hd-q" name="q" type="search" placeholder={t(lang, "search")} defaultValue={asked} autoComplete="off" enterKeyHint="search" aria-controls="hd-list"
          className={`peer h-full pl-3 pr-1 text-base lg:text-sm ${FIELD}`} />
        <button type="reset" aria-label={t(lang, "searchClear")} className="flex h-full w-[44px] min-w-[44px] shrink-0 items-center justify-center text-mute hover:text-brand peer-placeholder-shown:hidden" data-search-clear><X aria-hidden="true" className="size-5" /></button>
        <button type="submit" aria-label={t(lang, "search")} className="[display:grid] h-full w-12 shrink-0 place-items-center text-mute hover:text-brand"><Search aria-hidden="true" className="size-5" /></button>
      </form>
      <div id="hd-list" data-search-list hidden className={LIST}><Suggestions data={data} asked="" cards={[]} many={0} /></div>
    </div>
  );
}
const HEAD_ = "m-0 px-4 pb-1 pt-4 text-xs font-semibold text-mute";
/** What stands under the field: with nothing typed what others look for, then what was found. */
export function Suggestions({ data, asked, cards, many, searchedAs }: { searchedAs?: string | null; data: ShellData; asked: string; cards: CardProduct[]; many: number }) {
  const lang = data.lang;
  return (
    <div data-part="suggest">
      {!asked ? data.popular.length > 0 && (
        <>
          <p className={HEAD_}>{t(lang, "searchPopular")}</p>
          <ul className="m-0 flex list-none flex-wrap gap-2 px-4 pb-4 pt-1">
            {data.popular.map((one) => <li key={one.label}><a href={one.href} data-hit className="inline-flex min-h-11 items-center rounded-full bg-tint px-4 text-sm font-semibold text-brand no-underline hover:bg-well">{one.label}</a></li>)}
          </ul>
        </>
      ) : (
        <>
          <p className={HEAD_} role="status">{searchedAs ? t(lang, "searchedAs", { q: asked }) + " " + searchedAs : cards.length ? t(lang, "searchProducts") : t(lang, "searchNone", { q: asked })}</p>
          <ul className="m-0 list-none p-0">
            {cards.map((one) => (
              <li key={one.id}><a href={one.href} data-hit className="flex min-h-16 items-center gap-3 px-4 py-2 text-ink no-underline hover:bg-well focus-visible:bg-well">
                <span className="size-12 shrink-0 overflow-hidden rounded-control bg-well"><Photo photo={one.photo} sizes="48px" alt="" className="p-0.5" /></span>
                <span className="min-w-0 flex-1"><span className="line-clamp-2 text-sm font-semibold leading-snug" lang={foreign(lang)}>{one.name}</span>{one.brand && <span className="block text-xs text-mute">{one.brand}</span>}</span>
                <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{one.price === null ? t(lang, "askPrice") : money(lang, one.price)}</span>
              </a></li>
            ))}
          </ul>
          {many > cards.length && <a href={`${data.searchAction}?q=${encodeURIComponent(asked)}`} data-hit className="flex min-h-12 items-center justify-center gap-1 border-t border-line px-4 text-sm font-semibold text-brand no-underline hover:bg-tint">{t(lang, "searchAll", { q: asked })}<ChevronRight aria-hidden="true" className="size-4" /></a>}
        </>
      )}
    </div>
  );
}
