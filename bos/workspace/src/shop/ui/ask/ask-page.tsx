// origin: siso build. Where somebody asks the shop something: the answer out of what is written here, and below it a way to a person. It works without the script.
import { Check, ChevronRight, MessageCircle } from "lucide-react";
import type { Product } from "../../goods.ts";
import type { Reply } from "../../ask/answer.ts";
import { ASK, say } from "../../ask/words.ts";
import { askHref, foreign, href, type Lang } from "../../lib/now.ts";
import type { ShellData } from "../../lib/shell.ts";
import { ChatButtons, HotlineRows } from "../shell/header-menus.tsx";

export { askHref };
export const FIELD = "min-h-12 w-full min-w-0 rounded-control bg-card px-3.5 text-base shadow-[inset_0_0_0_1px_var(--color-line-strong)]", FULL = "inline-flex min-h-12 items-center justify-center rounded-control bg-band px-6 text-base font-semibold text-on-brand hover:bg-brand-deep";
export interface AskView { reply: Reply; of?: Product; tries: { topic: string; say: string }[]; sent: "yes" | "reach" | null }

export function AskPage({ lang, view, shell }: { lang: Lang; view: AskView; shell: ShellData }) {
  const { reply, of, sent } = view, w = ASK[lang], about = reply.of ?? of, own = foreign(lang), asked = !!reply.q, sure = reply.knows && !sent;
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-8 px-[var(--pad)] pb-16 pt-8 md:pt-14">
      <header className="grid gap-3">
        <h1 className="m-0 font-display text-3xl">{w.title}</h1>
        <p className="m-0 max-w-[56ch] text-base text-mute">{w.line}</p>
      </header>
      <form action={href(lang, "ask")} method="get" data-ask className="grid gap-3">
        <label className="sr-only" htmlFor="ask-q">{w.field}</label>
        <span className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <input id="ask-q" name="q" defaultValue={reply.q} maxLength={400} required autoComplete="off" enterKeyHint="send" placeholder={w.field} className={FIELD} />
          <button type="submit" className={FULL}>{w.go}</button>
        </span>
        {of && <p className="m-0 flex flex-wrap items-center gap-x-4 text-sm text-mute"><span lang={own}>{say(w.about, { name: of.name })}</span><input type="hidden" name="of" value={of.id} /><a className="inline-flex min-h-11 items-center text-ink underline underline-offset-4" href={askHref(lang)}>{w.whole}</a></p>}
      </form>
      <div className="grid gap-8" data-part="ask">
        {!asked && view.tries.length > 0 && (
          <section className="grid gap-1" aria-labelledby="ask-tries">
            <h2 id="ask-tries" className="m-0 text-sm font-semibold text-mute">{w.try}</h2>
            <ul className="m-0 list-none p-0">{view.tries.map((one) => <li key={one.topic} className="border-b border-line"><a href={askHref(lang, of?.id, one.say)} className="flex min-h-12 items-center justify-between gap-3 text-base text-ink no-underline hover:text-brand">{one.say}<ChevronRight aria-hidden="true" className="size-4 text-mute" /></a></li>)}</ul>
          </section>
        )}
        {asked && (
          <section className="grid gap-5" aria-label={w.title} role="status">
            {reply.which && <div className="grid gap-1"><h2 className="m-0 text-xl font-semibold">{w.which}</h2><ul className="m-0 list-none p-0" lang={own}>{reply.which.map((one) => <li key={one.id} className="border-b border-line"><a href={askHref(lang, one.id, reply.q)} className="flex min-h-12 items-center justify-between gap-3 text-base text-ink no-underline hover:text-brand">{one.name}<ChevronRight aria-hidden="true" className="size-4 text-mute" /></a></li>)}</ul></div>}
            {about && reply.told.some((one) => one.topic) && about !== of && <p className="m-0 text-sm text-mute" lang={own}>{say(w.about, { name: about.name })}</p>}
            {reply.told.length > 0 && (
              <dl className="m-0 grid gap-6">{reply.told.map((one, n) => (
                <div key={n} className="grid gap-1">
                  {(one.topic || one.head) && <dt className="text-sm font-semibold text-mute">{one.topic ? w.topic[one.topic] : one.head}</dt>}
                  {one.lines.map((line, k) => <dd key={k} className="m-0 text-xl leading-snug">{line.href ? <a href={line.href} className="inline-flex min-h-11 items-center text-ink underline decoration-line-strong underline-offset-4 hover:text-brand">{line.text}</a> : line.text}{line.note && <span className="block text-base text-mute">{line.note}</span>}</dd>)}
                </div>
              ))}</dl>
            )}
            {!reply.told.length && !reply.which && <p className="m-0 text-xl font-semibold">{w.none}</p>}
            {reply.missing.length > 0 && reply.told.length > 0 && <p className="m-0 text-base">{say(w.part, { what: reply.missing.map((one) => w.topic[one].toLocaleLowerCase(lang)).join(", ") })}</p>}
          </section>
        )}
        {sent === "yes"
          ? <p id="ask-person" className="m-0 flex items-start gap-2.5 text-base font-semibold" role="status"><Check aria-hidden="true" className="size-5 flex-none text-brand" />{w.sent}</p>
          : asked && !reply.which && (
            <details id="ask-person" open={!sure || undefined} className="border-t border-line pt-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 text-base font-semibold [&::-webkit-details-marker]:hidden"><MessageCircle aria-hidden="true" className="size-5 flex-none text-brand" />{sure ? w.other : w.send}</summary>
              <form action={href(lang, "ask")} method="post" className="grid gap-3 pt-3">
                <input type="hidden" name="q" value={reply.q} />{of && <input type="hidden" name="of" value={of.id} />}
                <span className="grid gap-3 md:grid-cols-2">
                  <label className="grid gap-1 text-sm font-semibold">{w.name}<input name="name" maxLength={80} autoComplete="name" className={FIELD} /></label>
                  <label className="grid gap-1 text-sm font-semibold">{w.reach}<input name="reach" maxLength={120} required autoComplete="tel" aria-invalid={sent === "reach" || undefined} aria-describedby={sent === "reach" ? "ask-wrong" : undefined} className={FIELD} /></label>
                </span>
                <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" />
                {sent === "reach" && <p id="ask-wrong" className="m-0 text-sm font-semibold text-sale" role="alert">{w.wrong}</p>}
                <button type="submit" className={`${FULL} justify-self-start`}>{w.give}</button>
              </form>
              {(shell.chats.length > 0 || shell.areas.some((one) => one.phone)) && <div className="grid gap-2 pt-6"><p className="m-0 text-sm font-semibold text-mute">{w.now}{shell.hours && ` · ${shell.hours}`}</p><HotlineRows data={shell} /><ChatButtons data={shell} /></div>}
            </details>
          )}
      </div>
    </div>
  );
}
