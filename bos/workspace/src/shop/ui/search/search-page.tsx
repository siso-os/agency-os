// origin: a partner's screen, taken over as code and set on the box.
import { MessageCircle, Search } from "lucide-react";
import { t } from "../../lib/i18n.ts";
import type { ShellData } from "../../lib/shell.ts";
import { CategoryGrid } from "../category/category-page.tsx";
import { CategoryTools } from "../category/filter-panel.tsx";
import type { ListView } from "../category/list-data.ts";
import { cn } from "../kit/cn.ts";
import { pillClass } from "../kit/pill.tsx";
export function SearchPage({ view, shell, searchedAs }: { searchedAs: string | null; view: ListView; shell: ShellData }) {
  const { lang, ask: { q }, all } = view, chat = shell.chats[0];
  return (
    <section className="pb-6" data-search>
      <div className="wrap">
        <h1 className={cn("m-0 mb-3 font-display text-xl leading-tight text-ink lg:text-3xl", !all && "sr-only")} data-part="title-count" aria-live="polite">{q ? t(lang, all ? "results" : "noneTitle", { q, n: view.count }) : t(lang, "search")}</h1>
        {searchedAs && <p className="m-0 mb-3 text-sm text-mute" role="status">{t(lang, "searchedAs", { q })} <strong>{searchedAs}</strong></p>}
        {all > 0 && !q && <p className="m-0 mb-3 text-sm text-mute">{t(lang, "items", { n: all })}</p>}
      </div>
      {all > 0 ? (all > 1 ? <CategoryTools view={view}><CategoryGrid view={view} card={shell.card} /></CategoryTools> : <CategoryGrid view={view} card={shell.card} />) : (
        <div className="wrap">
          <div className="mx-auto mt-4 flex max-w-xl flex-col items-center rounded-card bg-card px-4 pb-5 pt-8 text-center shadow-card" data-none>
            <Search aria-hidden="true" className="size-16 text-line-strong" strokeWidth={1} />
            <p className="m-0 mt-3 text-xl font-semibold leading-tight text-ink [overflow-wrap:anywhere] text-balance" role="status">{q ? t(lang, "noneTitle", { q }) : t(lang, "tryTitle")}</p>
            {q && <p className="m-0 mt-1 max-w-xs text-sm text-mute text-balance">{t(lang, "noneLine")}</p>}
            {shell.popular.length > 0 && <ul className="m-0 mt-3 grid w-[calc(100%+8px)] list-none grid-cols-2 p-0" aria-label={t(lang, "searchPopular")}>
              {shell.popular.map((one) => <li key={one.href} className="flex min-w-0"><a href={one.href} className={cn(pillClass({ surface: "panel" }), "w-full justify-center")}>{one.label}</a></li>)}
            </ul>}
            {q && chat && <a href={chat.href} rel="noopener" className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-control bg-band px-6 text-base font-semibold text-on-brand no-underline hover:bg-brand-deep"><MessageCircle aria-hidden="true" className="size-5" />{t(lang, "needAdvice")}</a>}
            <a href={shell.allHref} className={cn("inline-flex min-h-12 w-full items-center justify-center rounded-control px-6 text-sm font-semibold no-underline", q && chat ? "mt-1 text-brand hover:bg-tint" : "mt-3 bg-band text-on-brand hover:bg-brand-deep")}>{t(lang, "allProducts")}</a>
          </div>
        </div>
      )}
    </section>
  );
}
