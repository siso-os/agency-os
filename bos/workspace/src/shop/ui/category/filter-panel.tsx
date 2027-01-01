// origin: a partner's screen, taken over as code and set on the box. Every choice is an address, so all of it works without a script; with
// one, only the parts that changed are put in place.
import { Armchair, ChevronDown, X } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "../../lib/i18n.ts";
import { cn } from "../kit/cn.ts";
import { Pill, pillClass } from "../kit/pill.tsx";
import { PillRow } from "../kit/pill-row.tsx";
import { SortPills } from "../kit/sort-pills.tsx";
import { ArrowRow } from "../shell/arrow-row.tsx";
import { FilterSheet } from "./filter-sheet.tsx";
import { chosenCount, type ListView } from "./list-data.ts";
const TOKEN = "inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border-4 border-transparent bg-tint bg-clip-padding pl-3.5 pr-1 text-sm font-semibold leading-none text-brand no-underline hover:brightness-95";
export function CategoryTools({ view, children }: { view: ListView; children?: ReactNode }) {
  const { lang, quick, chosen } = view, any = quick.length > 0, many = chosenCount(view);
  return (
    <form className="group/tools relative mt-3 has-[details[open]]:z-[45] has-[details[open]]:before:fixed has-[details[open]]:before:inset-0 has-[details[open]]:before:z-[15] has-[details[open]]:before:bg-ink/40 has-[details[open]]:before:content-['']"
      action={view.here} method="get" data-filters data-ask>
      <span data-part="kept" hidden>{view.ask.q && <input type="hidden" name="q" value={view.ask.q} />}{view.ask.sort && <input type="hidden" name="sort" value={view.ask.sort} />}</span>
      {any && (
        <div className="wrap" data-panel>
          <div className="rounded-t-card bg-card px-3 pt-2 shadow-card md:px-4">
            <div className="flex items-center gap-1">
              <FilterSheet view={view} />
              <ArrowRow lang={lang} className="flex-1">
                <PillRow label={t(lang, "filter")}>
                  {quick.map((one, i) => <span key={one.name + one.value} className="flex" data-part={`quick-${i}`}><Pill href={one.href} data-ask data-again={`${one.name} ${one.value}`} aria-current={one.on ? "true" : undefined}>{one.label}</Pill></span>)}
                </PillRow>
              </ArrowRow>
            </div>
            <div data-part="tokens">
              {many > 0 && <>
                <div className="flex items-center justify-between gap-3 pt-1">
                  <p className="m-0 text-sm font-semibold" role="status">{t(lang, "chosenN", { n: many })}</p>
                  <a href={view.clear} data-ask className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-brand underline underline-offset-4">{t(lang, "clearAll")}</a>
                </div>
                <ul className="m-0 -mx-[4px] flex list-none flex-wrap p-0">
                  {chosen.map((one) => <li key={one.name + one.value} className="flex"><a href={one.href} data-ask className={TOKEN} aria-label={t(lang, "without", { name: one.label })}>{one.label}<span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-card"><X className="size-3.5" strokeWidth={2.5} /></span></a></li>)}
                </ul>
              </>}
            </div>
            <div className="mt-2 border-t border-line" />
          </div>
        </div>
      )}
      <div aria-hidden="true" data-stuck-mark />
      <div className="group/sort wrap sticky top-[var(--hd-h)] z-10" data-sortbar>
        <div className={cn(any ? "rounded-b-card [clip-path:inset(0_-16px_-16px_-16px)]" : "rounded-card", "flex items-center gap-3 bg-card px-3 py-2 shadow-card md:px-4",
          "max-md:group-data-[stuck]/sort:-mx-[var(--pad)] max-md:group-data-[stuck]/sort:rounded-t-none max-md:group-data-[stuck]/sort:px-[var(--pad)]")}>
          <div className="flex min-w-0 flex-1" data-part="sort"><SortPills legend={t(lang, "sortBy")} lead={t(lang, "sortLead")} items={view.sorts} surface="panel" className="min-w-0 flex-1" /></div>
          {view.cards.filter((one) => one.scene && !one.near).length * 3 >= view.cards.length * 2 && view.cards.length > 1 && (
            <button type="button" hidden data-rooms aria-pressed="false" className={cn(pillClass({ surface: "panel" }), "-mr-[4px] gap-2 aria-pressed:bg-brand aria-pressed:text-on-brand")}><Armchair aria-hidden="true" className="size-4" />{t(lang, "inRooms")}</button>
          )}
          {any && (
            <span className="hidden shrink-0 group-data-[stuck]/sort:flex">
              <button type="button" data-open-filters className={cn(pillClass({ surface: "panel" }), "-mr-[4px] gap-2 font-semibold")}>{t(lang, "filter")}<ChevronDown aria-hidden="true" className="size-4" /></button>
            </span>
          )}
        </div>
      </div>
      {children}
    </form>
  );
}
