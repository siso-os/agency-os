// origin: a partner's screen, taken over as code and set on the box. One line of the basket, and one that is kept for later. Each is a form
// of its own, so the basket can be changed without a script too.
import type { BasketLine } from "../../lib/cart.ts";
import { money, stateText, t } from "../../lib/i18n.ts";
import { foreign, type Lang } from "../../lib/now.ts";
import { productHref } from "../../lib/shell.ts";
import { cn } from "../kit/cn.ts";
import { Photo } from "../product/photo.tsx";
const WELL = "block size-[80px] shrink-0 overflow-hidden rounded-control bg-well md:size-[96px] [&_img]:p-[6%]";
const STEP = "group/step grid size-[44px] cursor-pointer place-items-center rounded-full text-xl text-ink aria-disabled:cursor-default aria-disabled:text-line-strong";
const ROUND = "grid size-[32px] place-items-center rounded-full bg-card shadow-card group-hover/step:bg-tint group-aria-disabled/step:bg-transparent group-aria-disabled/step:shadow-none";
const REMOVE = "-mr-2.5 -mt-2.5 grid size-[44px] shrink-0 cursor-pointer place-items-center rounded-full text-mute hover:bg-well hover:text-ink lg:col-start-5 lg:row-start-1 lg:m-0";
export const LINE_COLS = "lg:grid-cols-[72px_minmax(0,1fr)_120px_minmax(120px,max-content)_44px] lg:gap-x-3 xl:grid-cols-[96px_minmax(0,1fr)_120px_minmax(150px,max-content)_44px] xl:gap-x-4";
const LINE = `grid grid-cols-[80px_minmax(0,1fr)_auto] gap-x-3 py-4 md:grid-cols-[96px_minmax(0,1fr)_auto] md:gap-x-4 lg:items-center ${LINE_COLS}`;
const LATER = "min-h-[44px] cursor-pointer rounded-control px-2 text-sm font-semibold text-brand hover:bg-tint max-[379px]:px-0 max-[379px]:text-xs";
const Cross = () => <span aria-hidden="true" className="text-xl leading-none">×</span>;
const act = (name: string, id: string) => ({ type: "submit" as const, name: "do", value: name, "data-again": `${name} ${id}` });

export function CartLine({ lang, line, action }: { lang: Lang; line: BasketLine; action: string }) {
  const { id, qty, product: p, variant: v, most, total, before } = line, said = foreign(lang), sale = before > total, name = [p.name, v.label].filter(Boolean).join(", "), full = qty >= most, href = productHref(lang, p, id);
  const wrong = v.state === "out" ? stateText(lang, "out") : qty > most ? t(lang, "qtyLeft", { n: most }) : null;
  return (
    <li data-line={id} className="border-b border-line last:border-b-0">
      <form action={action} method="post" data-ask className={LINE}>
        <input type="hidden" name="id" value={id} />
        <a className={`${WELL} lg:size-[72px] xl:size-[96px]`} href={href} tabIndex={-1} aria-hidden="true"><Photo of={p} photo={p.photos[Math.max(0, v.photoAt)]} sizes="96px" alt="" /></a>
        <a className="min-w-0 text-ink no-underline hover:[&>span:first-child]:underline" href={href}>
          <span className="block text-pretty font-semibold leading-snug [overflow-wrap:anywhere]" lang={said}>{p.name}</span>
          {(v.label || v.code) && <span className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm text-mute">{v.label && <span lang={said}>{v.label}</span>}{v.code && <span className="[overflow-wrap:anywhere]">{t(lang, "codeShort")}&nbsp;{v.code}</span>}</span>}
          {wrong ? <span className="mt-1 block text-xs font-semibold text-sale">{wrong}</span> : v.state === "order" && <span className="mt-1 block text-xs font-semibold text-wait">{stateText(lang, "order")}</span>}
        </a>
        <button {...act("drop", id)} className={REMOVE} aria-label={t(lang, "without", { name })}><Cross /></button>
        <div className="col-span-3 mt-3 flex flex-wrap items-center justify-between gap-3 lg:contents">
          <div className="inline-flex items-center gap-1 lg:col-start-3 lg:row-start-1 lg:flex-col lg:gap-0 lg:justify-self-center">
            <div className="inline-flex items-center rounded-full bg-well" role="group" aria-label={`${t(lang, "quantity")}: ${name}`}>
              <button {...act("less", id)} className={STEP} aria-label={t(lang, "decrease")}><span className={ROUND}>−</span></button>
              <output className="min-w-[32px] text-center font-semibold tabular-nums" aria-live="polite">{qty}</output>
              <button {...act("more", id)} className={STEP} aria-label={t(lang, "increase")} aria-disabled={full || undefined}><span className={ROUND}>+</span></button>
            </div>
            {wrong && v.state !== "out" ? <button {...act("most", id)} className={LATER}>{t(lang, "takeN", { n: most })}</button> : <button {...act("later", id)} className={LATER} aria-label={`${t(lang, "later")}: ${name}`}>{t(lang, "later")}</button>}
          </div>
          <p className="m-0 ml-auto text-right lg:col-start-4 lg:row-start-1">
            <span className={cn("block whitespace-nowrap text-base font-bold tabular-nums", sale ? "text-sale" : "text-ink")}>{money(lang, total)}</span>
            {qty > 1 ? <span className="block whitespace-nowrap text-sm tabular-nums text-mute">{qty} × {money(lang, v.price!)}</span> : sale && <s className="block whitespace-nowrap text-sm tabular-nums text-mute">{money(lang, before)}</s>}
          </p>
        </div>
      </form>
    </li>
  );
}
/** Something that was in the basket and is not sold any more. */
export function GoneLine({ lang, id, action }: { lang: Lang; id: string; action: string }) {
  return (
    <li data-line={id} className="border-b border-line last:border-b-0">
      <form action={action} method="post" data-ask className={LINE}>
        <input type="hidden" name="id" value={id} />
        <span className={WELL}><Photo photo={null} sizes="96px" alt="" /></span>
        <p className="m-0 min-w-0 self-center text-sm text-mute">{t(lang, "lineGone")}</p>
        <button {...act("drop", id)} className={REMOVE} aria-label={t(lang, "remove")}><Cross /></button>
      </form>
    </li>
  );
}
export function LaterLine({ lang, line, action }: { lang: Lang; line: BasketLine; action: string }) {
  const { id, product: p, variant: v } = line, said = foreign(lang), out = v.state === "out";
  return (
    <li className="border-b border-line last:border-b-0">
      <form action={action} method="post" data-ask className="flex items-center gap-3 py-3">
        <input type="hidden" name="id" value={id} />
        <a className="flex min-w-0 flex-1 items-center gap-3 text-ink no-underline hover:[&_b]:underline" href={productHref(lang, p, id)}>
          <span className="block size-[56px] shrink-0 overflow-hidden rounded-control bg-well [&_img]:p-[6%]"><Photo of={p} photo={p.photos[Math.max(0, v.photoAt)]} sizes="96px" alt="" /></span>
          <span className="grid min-w-0 text-sm leading-snug"><b className="line-clamp-2 font-semibold" lang={said}>{p.name}</b>
            {v.label && <span className="text-mute" lang={said}>{v.label}</span>}<span className="tabular-nums text-mute">{[money(lang, v.price!), out ? stateText(lang, "out") : ""].filter(Boolean).join(" · ")}</span></span>
        </a>
        {!out && <button {...act("back", id)} className="min-h-[44px] shrink-0 cursor-pointer rounded-control bg-tint px-3 text-sm font-semibold text-brand hover:bg-well" aria-label={`${t(lang, "toBasket")}: ${p.name}`}>{t(lang, "toBasket")}</button>}
        <button {...act("forget", id)} className="-mr-2.5 grid size-[44px] shrink-0 cursor-pointer place-items-center rounded-full text-mute hover:bg-well hover:text-ink" aria-label={t(lang, "without", { name: p.name })}><Cross /></button>
      </form>
    </li>
  );
}
