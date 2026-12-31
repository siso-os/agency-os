// origin: a partner's screen, taken over as code and set on the box.
import { ChevronRight, X } from "lucide-react";
import { costWords, waysHere } from "../../lib/delivery.ts";
import { t } from "../../lib/i18n.ts";
import { foreign, own, type Lang } from "../../lib/now.ts";
import type { PromiseCard as Card, ShellData } from "../../lib/shell.ts";
import { OwnIcon } from "../kit/own-icon.tsx";
import { ChatButtons, HotlineRows } from "../shell/header-menus.tsx";
const SHEET = "terms-sheet";
function PromiseCard({ one, lang }: { one: Card; lang: Lang }) {
  return (
    <li className="flex min-h-15 flex-wrap items-center gap-1.5 rounded-card bg-card px-1.5 py-2 shadow-card min-[375px]:gap-2 min-[375px]:px-2 min-[1280px]:gap-2.5 min-[1280px]:px-3">
      <OwnIcon mark={one.mark} className="size-8 min-[390px]:size-10 min-[768px]:max-[1023px]:size-8" />
      <span className="grid flex-1 basis-0 leading-snug" lang={foreign(lang)}>
        <span className={one.free ? "text-pretty text-sm font-semibold text-ok" : "text-pretty text-sm font-semibold"}>{one.title}</span>
        {one.note && <span className="text-pretty text-xs text-mute">{one.note}</span>}
      </span>
    </li>
  );
}
/** What the shop promises, as cards, and the whole of it on a sheet. */
export function TermsList({ lang, all, total, shell }: { lang: Lang; all: Card[]; total: number; shell: ShellData }) {
  const ways = waysHere(), long = all.filter((one) => one.text), more = ways.length > 0 || long.length > 0;
  return (
    <div className="grid gap-3">
      <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 min-[768px]:max-[899px]:grid-cols-4" data-promises>{all.map((one) => <PromiseCard key={one.id} one={one} lang={lang} />)}</ul>
      {more && (
        <button type="button" popoverTarget={SHEET}
          className="flex min-h-12 w-full items-center justify-center gap-1 rounded-card bg-card px-4 text-sm font-semibold text-brand shadow-card hover:bg-tint">
          {t(lang, "promisesMore")}<ChevronRight aria-hidden="true" className="size-4" />
        </button>
      )}
      {more && (
        <div id={SHEET} popover="auto" role="dialog" aria-labelledby={`${SHEET}-title`} data-terms-sheet
          className="m-0 mt-auto max-h-[88svh] w-full max-w-none overflow-y-auto rounded-t-block border-0 bg-card p-0 text-ink shadow-pop backdrop:bg-ink/40 min-[900px]:m-auto min-[900px]:w-[560px] min-[900px]:rounded-card">
          <div className="sticky top-0 flex items-center justify-between gap-3 bg-card px-4 pb-2 pt-4 md:px-5">
            <h2 id={`${SHEET}-title`} className="m-0 font-display text-base lg:text-xl">{t(lang, "promisesMore")}</h2>
            <button type="button" popoverTarget={SHEET} popoverTargetAction="hide" className="grid size-11 place-items-center rounded-full text-brand-deep hover:bg-tint" aria-label={t(lang, "close")}>
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          <div className="grid gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-5 md:pb-5">
            <ul className="m-0 grid list-none gap-3.5 p-0 text-sm leading-normal" data-terms>
              {ways.map((way) => <Line key={way.id} mark={way.pickup ? "store" : "truck"} title={own(way.name, lang)} text={[costWords(lang, way, total), way.days ? t(lang, "inDays", { a: way.days[0], b: way.days[1] }) : ""].filter(Boolean).join(" · ")} lang={lang} />)}
              {long.map((one) => <Line key={one.id} mark={one.mark} title={one.title} text={one.text} lang={lang} />)}
            </ul>
            {(shell.areas.some((one) => one.phone) || shell.chats.length > 0) && (
              <div className="grid gap-2">
                <p className="m-0 text-sm font-semibold">{t(lang, "needAdvice")}</p>
                <HotlineRows data={shell} /><ChatButtons data={shell} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
function Line({ mark, title, text, lang }: { mark: Card["mark"]; title: string; text: string; lang: Lang }) {
  return (
    <li className="grid grid-cols-[40px_minmax(0,1fr)] items-start gap-3 border-b border-line pb-3.5 last:border-b-0 last:pb-0">
      <OwnIcon mark={mark} className="size-10 flex-none" />
      <div className="whitespace-pre-line text-pretty" lang={foreign(lang)}><strong className="font-semibold">{title}</strong>{text && <><br />{text}</>}</div>
    </li>
  );
}
