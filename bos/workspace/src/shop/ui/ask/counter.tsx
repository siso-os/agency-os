// origin: siso build. The counter of the shop: somebody of the house stands behind it, a few things of the shop on the shelf, and every question is answered out of
// what is written here, with the thing itself and the way to it. The same on its own page and on the card over any other; without the script it is a page.
import type { CSSProperties } from "react";
import { ArrowUp, Check, ChevronRight, MapPin, X } from "lucide-react";
import type { Product } from "../../goods.ts";
import type { Line, Reply, Told } from "../../ask/answer.ts";
import { doorsNow, keeperIn, poseOf, shelved, type Shelved } from "../../ask/counter.ts";
import type { Topic } from "../../ask/read.ts";
import { ASK, say } from "../../ask/words.ts";
import { srcOf, widthsOf } from "../../lib/images.ts";
import { askHref, foreign, href, type Lang } from "../../lib/now.ts";
import { productHref, toCard, visitsOf, type ShellData } from "../../lib/shell.ts";
import { t } from "../../lib/i18n.ts";
import { ShopFront } from "../home/visit.tsx";
import { OwnIcon, type OwnIconName } from "../kit/own-icon.tsx";
import { Photo } from "../product/photo.tsx";
import { Price } from "../product/price.tsx";
import { ChatButtons, HotlineRows } from "../shell/header-menus.tsx";
import { OverPage } from "../shell/over-page.tsx";

export interface AskView { reply: Reply; of?: Product; tries: { topic: Topic; say: string; peek: string }[]; sent: "yes" | "reach" | null }
export const FIELD = "min-h-12 w-full min-w-0 rounded-control bg-card px-3.5 text-base font-normal shadow-[inset_0_0_0_1px_var(--color-line-strong)]", FULL = "inline-flex min-h-12 items-center justify-center rounded-control bg-band px-6 text-base font-semibold text-on-brand hover:bg-brand-deep";
const ROW = "ct-row rounded-card text-ink no-underline hover:bg-tint", SMALL = "m-0 text-sm text-mute";
const ICON: Record<Topic, OwnIconName> = { bring: "truck", back: "return", open: "clock", where: "pin", pay: "pay", stock: "store", price: "tag", goes: "bag", promise: "warranty", size: "measure", made: "award", care: "paper", weight: "measure", person: "headset" };
const TopicSign = ({ mark }: { mark: OwnIconName }) => <span aria-hidden="true" className="ct-sign rounded-control bg-tint"><OwnIcon mark={mark} bare className="size-7" /></span>;

/** The face in the round button that opens it, and in the bar at the foot of a phone. */
export function KeeperFace({ className = "" }: { className?: string }) {
  const src = srcOf(keeperIn("hello"));
  return <span aria-hidden="true" className={`ct-face bg-band ${className}`}>{src ? <img src={src} srcSet={widthsOf(src)} sizes="96px" alt="" loading="lazy" decoding="async" /> : <OwnIcon mark="chat" bare className="ct-face-none" />}</span>;
}
function CounterShelf({ all, side }: { all: Shelved[]; side: "left" | "right" }) {
  return <ul className="ct-things m-0 list-none p-0" data-side={side}>{all.map((one) => <li key={one.id} style={{ "--w": one.wide, "--r": one.shape } as CSSProperties}><img src={srcOf(one.src)} srcSet={widthsOf(srcOf(one.src))} sizes="96px" alt="" loading="lazy" decoding="async" /></li>)}</ul>;
}
function CounterWall({ lang, view }: { lang: Lang; view: AskView }) {
  const pose = poseOf(view.reply, view.sent), src = srcOf(keeperIn(pose)), { left, right } = shelved(), doors = doorsNow(lang);
  return (
    <div className="ct-behind bg-band" data-pose={pose} data-short={pose !== "hello" || undefined} data-nobody={!src || undefined}>
      <div aria-hidden="true" className="ct-wall"><CounterShelf all={left} side="left" /><CounterShelf all={right} side="right" /></div>
      {src ? <img className="ct-keeper" src={src} srcSet={widthsOf(src)} sizes="260px" alt="" loading="lazy" decoding="async" /> : <KeeperFace className="ct-keeper-none" />}
      {doors && <p className="sh-front-open ct-doors" data-open={doors.open || undefined}>{doors.said}</p>}
    </div>
  );
}

/** One thing in an answer. `to`: where it leads when it is not its own page. */
function ToldThing({ lang, of, to }: { lang: Lang; of: Product; to?: string }) {
  const card = toCard(lang, of);
  return (
    <a href={to ?? productHref(lang, of, of.lead)} data-ask={to ? "" : undefined} className={ROW}>
      <span className="ct-photo rounded-control"><Photo photo={card.photo} of={{ id: of.id, name: of.name }} alt="" sizes="72px" /></span>
      <div className="grid min-w-0 flex-1 gap-0.5"><strong className="line-clamp-2 text-base font-semibold leading-snug" lang={foreign(lang)}>{of.name}</strong><Price lang={lang} price={card.price} was={card.was} />{card.says && <span className="line-clamp-1 text-sm text-mute">{card.says}</span>}</div>
      <ChevronRight aria-hidden="true" className="size-5 flex-none text-mute" />
    </a>
  );
}
function ToldPlaces({ lang, lines }: { lang: Lang; lines: Line[] }) {
  const all = visitsOf(lang).flatMap((one) => { const says = lines.filter((line) => line.at === one.id); return says.length ? [{ ...one, says }] : []; }), rest = lines.filter((line) => !all.some((one) => one.id === line.at));
  return (
    <>
      <ul className="ct-places m-0 list-none p-0">{all.map((one) => (
        <li key={one.id} className="overflow-hidden rounded-card bg-card shadow-card">
          <ShopFront pictures={one.pictures} open={one.open} sizes="360px" />
          <a href={one.map} rel="noopener" className="flex items-center gap-3 p-3 text-ink no-underline hover:bg-tint">
            <span className="grid min-w-0 flex-1 gap-0.5"><strong className="text-base font-semibold leading-snug" lang={foreign(lang)}>{one.label}</strong>{one.says.map((line) => <span key={line.text} className="text-base">{line.text}</span>)}{one.says[0]!.text !== one.address && <span className="text-sm text-mute">{one.address}</span>}</span>
            <MapPin aria-hidden="true" className="size-5 flex-none text-brand" /><span className="sr-only">{t(lang, "directions")}</span>
          </a>
        </li>
      ))}</ul>
      {rest.length > 0 && <ToldLines lines={rest} />}
    </>
  );
}
const ToldLines = ({ lines }: { lines: Line[] }) => <ul className="m-0 grid list-none gap-3 p-0">{lines.map((line) => <li key={line.text + (line.note ?? "")} className="grid gap-0.5">{line.href ? <a href={line.href} className="inline-flex min-h-11 items-center justify-between gap-3 text-lg font-semibold leading-snug text-ink underline decoration-line-strong underline-offset-4 hover:text-brand">{line.text}</a> : <span className="text-lg font-semibold leading-snug text-ink">{line.text}</span>}{line.note && <span className="text-base leading-snug text-mute">{line.note}</span>}</li>)}</ul>;
function ToldPart({ lang, told }: { lang: Lang; told: Told }) {
  const w = ASK[lang], { topic, head, lines, things, more } = told;
  return (
    <div className="ct-told">
      <h3 className="m-0 flex items-center gap-2.5 text-base font-semibold text-ink">{topic && <TopicSign mark={ICON[topic]} />}{topic ? w.topic[topic] : head}</h3>
      {things && <ul className="ct-list m-0 list-none p-0">{things.map((one) => <li key={one.id}><ToldThing lang={lang} of={one} /></li>)}</ul>}
      {told.places ? <ToldPlaces lang={lang} lines={lines} /> : things && lines.length ? <ul className="m-0 flex list-none flex-wrap gap-2 p-0">{lines.map((line) => <li key={line.text} className="rounded-full bg-well px-3 py-1.5 text-sm text-ink">{line.text}</li>)}</ul> : lines.length > 0 && <ToldLines lines={lines} />}
      {more && <a href={more.href} className="inline-flex min-h-11 items-center gap-1 justify-self-start text-base font-semibold text-brand no-underline hover:underline">{more.text}<ChevronRight aria-hidden="true" className="size-4" /></a>}
    </div>
  );
}

/** Everything of it but the frame it stands in. */
export function ShopCounter({ lang, view, shell }: { lang: Lang; view: AskView; shell: ShellData }) {
  const { reply, of, sent } = view, w = ASK[lang], own = foreign(lang), about = reply.of ?? of, fresh = !reply.q || (!!reply.hello && !sent), sure = reply.knows && !sent, shown = reply.told.some((one) => one.things?.some((each) => each.id === about?.id)), done = reply.told.flatMap((one) => one.topic ?? []);
  const rest = view.tries.filter((one) => !done.includes(one.topic)).slice(0, 3), ways = shell.chats.length > 0 || shell.areas.some((one) => one.phone);
  const talk = ways && <div className="grid gap-2"><p className={`${SMALL} font-semibold`}>{w.now}{shell.hours && ` · ${shell.hours}`}</p><HotlineRows data={shell} /><ChatButtons data={shell} /></div>;
  return (
    <div className="ct" data-part="ask" data-counter-body>
      <CounterWall lang={lang} view={view} />
      <div className="ct-talk bg-card" data-counter-talk>
        {fresh ? (
          <>
            <div className="grid gap-1"><h2 className="m-0 font-display text-xl leading-tight">{of ? w.helloOne : w.hello}</h2><p className={SMALL}>{w.line}</p></div>
            {of && <div><ToldThing lang={lang} of={of} /><a className="inline-flex min-h-11 items-center text-sm text-ink underline underline-offset-4" data-ask href={askHref(lang)}>{w.whole}</a></div>}
            {view.tries.length > 0 && <ul className="ct-list m-0 list-none p-0" aria-label={w.try}>{view.tries.map((one) => <li key={one.topic}><a href={askHref(lang, of?.id, one.say)} data-ask className={ROW}><TopicSign mark={ICON[one.topic]} /><span className="grid min-w-0 flex-1"><strong className="text-base font-semibold leading-snug">{one.say}</strong><span className="truncate text-sm text-mute" lang={one.topic === "goes" ? own : undefined}>{one.peek}</span></span><ChevronRight aria-hidden="true" className="size-5 flex-none text-mute" /></a></li>)}</ul>}
            {talk}
          </>
        ) : (
          <>
            <p className="ct-asked rounded-card bg-band text-on-brand"><span className="sr-only">{w.you}: </span>{reply.q}</p>
            <section className="grid gap-5" aria-label={w.title} role="status">
              {about && !shown && (reply.told.some((one) => one.topic) || !reply.told.length) && !reply.which && <ToldThing lang={lang} of={about} />}
              {reply.which && <div className="ct-told"><h3 className="m-0 font-display text-xl leading-tight">{w.which}</h3><ul className="ct-list m-0 list-none p-0">{reply.which.map((one) => <li key={one.id}><ToldThing lang={lang} of={one} to={askHref(lang, one.id, reply.q)} /></li>)}</ul></div>}
              {reply.told.map((one, n) => <ToldPart key={n} lang={lang} told={one} />)}
              {!reply.knows && !sent && <div className="ct-told"><h3 className="m-0 font-display text-xl leading-tight">{reply.told.length && reply.missing.length ? say(w.part, { what: reply.missing.map((one) => w.topic[one].toLowerCase()).join(", ") }) : reply.told.length ? w.other : w.none}</h3></div>}
              {sent === "yes" && <p className="m-0 flex items-start gap-2 text-lg font-semibold leading-snug"><Check aria-hidden="true" className="mt-1 size-5 flex-none text-ok" />{w.sent}</p>}
            </section>
            {sent !== "yes" && (
              <details id="ask-person" open={!sure || undefined} className="ct-person">
                <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-ink underline underline-offset-4" hidden={!sure}>{w.other}</summary>
                <form action={href(lang, "ask")} method="post" data-ask className="grid gap-3 rounded-card bg-well p-4">
                  <p className="m-0 text-base font-semibold">{w.send}</p>
                  <input type="hidden" name="q" value={reply.q} />{about && <input type="hidden" name="of" value={about.id} />}
                  <label className="grid gap-1 text-sm font-semibold">{w.name}<input name="name" maxLength={80} autoComplete="name" className={FIELD} /></label>
                  <label className="grid gap-1 text-sm font-semibold">{w.reach}<input name="reach" maxLength={120} required autoComplete="tel" aria-invalid={sent === "reach" || undefined} aria-describedby={sent === "reach" ? "ask-wrong" : undefined} className={FIELD} /></label>
                  <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" />
                  {sent === "reach" && <p id="ask-wrong" className="m-0 text-sm font-semibold text-sale" role="alert">{w.wrong}</p>}
                  <button type="submit" className={`${FULL} justify-self-start`}>{w.give}</button>
                </form>
                {talk && <div className="pt-5">{talk}</div>}
              </details>
            )}
            {rest.length > 0 && <div className="grid gap-2"><p className={`${SMALL} font-semibold`}>{w.again}</p><ul className="m-0 flex list-none flex-wrap gap-2 p-0">{rest.map((one) => <li key={one.topic}><a href={askHref(lang, of?.id, one.say)} data-ask className="inline-flex min-h-11 items-center rounded-full bg-tint px-4 text-sm font-semibold text-brand no-underline hover:bg-well">{one.say}</a></li>)}</ul></div>}
          </>
        )}
      </div>
      <form action={href(lang, "ask")} method="get" data-ask data-counter-ask className="ct-field bg-card">
        <label className="sr-only" htmlFor="ask-q">{w.field}</label>{of && <input type="hidden" name="of" value={of.id} />}
        <input id="ask-q" name="q" defaultValue="" maxLength={400} required autoComplete="off" enterKeyHint="send" placeholder={w.field} className="min-h-12 w-full min-w-0 rounded-full bg-well px-5 text-base" />
        <button type="submit" aria-label={w.go} className="grid size-12 flex-none place-items-center rounded-full bg-band text-on-brand hover:bg-brand-deep"><ArrowUp aria-hidden="true" className="size-5" /></button>
      </form>
    </div>
  );
}
/** The card over the page. It is there from the start, so it opens at once and says hello while an answer is on its way. */
export function CounterSheet({ lang, view, shell }: { lang: Lang; view: AskView; shell: ShellData }) {
  const w = ASK[lang];
  return (
    <OverPage className="ct-sheet max-h-none bg-card shadow-pop" aria-label={w.title} data-counter-sheet data-sheet tabIndex={-1}>
      <ShopCounter lang={lang} view={view} shell={shell} />
      <button type="button" className="ct-close grid size-11 place-items-center rounded-full bg-card text-ink shadow-card hover:bg-tint" aria-label={w.close} data-close><X aria-hidden="true" className="size-5" /></button>
      <p className="sr-only" aria-live="polite" data-counter-says />
    </OverPage>
  );
}
