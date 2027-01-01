// origin: siso build. Good to know: delivery, sending back, the guarantee and paying on one page, each under its own picture, and the shops themselves below.
import { ASK } from "../../ask/words.ts";
import { t } from "../../lib/i18n.ts";
import type { Known } from "../../lib/know.ts";
import { askHref, foreign, shop, type Lang } from "../../lib/now.ts";
import { visitsOf } from "../../lib/shell.ts";
import { KeeperFace } from "../ask/counter.tsx";
import { Visit } from "../home/visit.tsx";
import { OwnIcon } from "../kit/own-icon.tsx";
import { Pill } from "../kit/pill.tsx";
import { PillRow } from "../kit/pill-row.tsx";
import { WidePicture } from "../kit/wide-picture.tsx";

function Card({ lang, one }: { lang: Lang; one: Known }) {
  return (
    <section id={one.id} aria-labelledby={`h-${one.id}`} className="kn-card rounded-block bg-card shadow-card" data-know={one.id}>
      <div className="kn-top bg-brand-deep text-cream">
        <WidePicture picture={one.picture} dark={one.own || undefined} sizes="(min-width: 1024px) 600px, 100vw" />
        <h2 id={`h-${one.id}`} className="relative z-10 m-0 max-w-[58%] font-display text-xl font-bold leading-tight text-cream lg:text-3xl">{one.title}</h2>
      </div>
      <div className="kn-body">
        {one.way && (
          <ol className="kn-way rounded-control bg-well">
            <li><strong className="font-semibold">{t(lang, "knowOrder")}</strong><span>{one.way.from}</span></li>
            <li aria-hidden="true" className="kn-road"><OwnIcon mark="truck" bare className="size-10" /></li>
            <li><strong className="font-semibold">{t(lang, "knowThere")}</strong><span>{one.way.until}</span></li>
          </ol>
        )}
        <ul className="kn-lines" lang={foreign(lang)}>{one.lines.map((line) => <li key={line.text}><strong className="font-semibold">{line.text}</strong>{line.note && <span>{line.note}</span>}</li>)}</ul>
      </div>
    </section>
  );
}
export function KnowPage({ lang, known }: { lang: Lang; known: Known[] }) {
  const places = visitsOf(lang), w = ASK[lang];
  return (
    <div data-section="know">
      <header className="wrap mt-4 lg:mt-6">
        <h1 className="m-0 font-display text-2xl font-bold leading-tight text-ink lg:text-4xl">{t(lang, "knowTitle")}</h1>
        <p className="m-0 mt-1 text-sm text-mute lg:mt-2 lg:text-base">{t(lang, "knowLine")}</p>
        <PillRow className="mt-3 lg:mt-4">{[...known, ...(places.length ? [{ id: "open", title: w.topic.open }] : [])].map((one) => <Pill key={one.id} href={`#${one.id}`} surface="ground">{one.title}</Pill>)}</PillRow>
      </header>
      <div className="wrap kn-grid mt-3 lg:mt-5">{known.map((one) => <Card key={one.id} lang={lang} one={one} />)}</div>
      {places.length > 0 && <div id="open" className="kn-open"><Visit lang={lang} places={places} /></div>}
      {shop().set.ask && (
        <div className="wrap mt-(--section) lg:mt-(--section-lg)">
          <a href={askHref(lang)} data-counter-open className="kn-ask rounded-block bg-card text-ink no-underline shadow-card">
            <KeeperFace className="kn-face" />
            <span className="min-w-0 flex-1"><strong className="block font-display text-base font-semibold leading-snug lg:text-xl">{t(lang, "knowElse")}</strong><span className="block text-sm leading-normal text-mute">{w.line}</span></span>
            <span className="inline-flex min-h-11 flex-none items-center rounded-full bg-brand px-5 text-sm font-semibold text-on-brand max-sm:hidden">{w.link}</span>
          </a>
        </div>
      )}
    </div>
  );
}
