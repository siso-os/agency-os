// origin: siso build. A page of words in the shop: written in Docs, drawn with the shop's letters. A thing named in a sentence says what it costs now, and a line of
// nothing but things stands there as goods.
import { Fragment, type ReactNode } from "react";
import { dateFormat, intlLocale } from "@siso-blocks/bos/ui";
import type { Block } from "../../../docs/door.ts";
import { htmlOf } from "../../../docs/html.ts";
import { goodsOf, leafPath, saidIn, type Shown } from "../../../found/leaf.ts";
import { money, t } from "../../lib/i18n.ts";
import { href, shop, type Lang } from "../../lib/now.ts";
import { productHref, toCard, type ShellData } from "../../lib/shell.ts";
import { srcOf } from "../../lib/images.ts";
import { ProductCard } from "../cards/product-card.tsx";

const productAt = (id: string) => { const { goods } = shop(); return goods.of.get(id) ?? goods.byId.get(id); };
function drawn(lang: Lang) {
  const { found } = shop();
  return {
    name: (of: string, id: string) => { const one = of === "row" ? productAt(id) : undefined; return one ? (one.price === null ? one.name : `${one.name} (${money(lang, one.price)})`) : found?.name(of, id) ?? ""; },
    href: (of: string, id: string) => { const one = of === "row" ? productAt(id) : undefined, leaf = of === "doc" ? found?.byDoc.get(id) : undefined; return one ? productHref(lang, one) : leaf ? href(lang, leafPath(leaf.slug)) : undefined; },
    file: (url: string) => srcOf(url) ?? undefined,
  };
}
export function ReadPage({ leaf, shell }: { leaf: Shown; shell: ShellData }) {
  const { lang } = shell, is = saidIn(leaf, lang), how = drawn(lang), parts: ReactNode[] = []; let words: Block[] = [];
  const say = () => { if (words.length) parts.push(<div className="ws-p max-w-[68ch] text-base" dangerouslySetInnerHTML={{ __html: htmlOf(words, how) }} />); words = []; };
  for (const block of is.body) {
    const goods = [...new Set(goodsOf(block).flatMap((id) => productAt(id) ?? []))];
    // What is no longer in the shop leaves no empty line behind.
    if (!goodsOf(block).length) { words.push(block); continue; }
    say(); if (goods.length) parts.push(<ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 min-[600px]:grid-cols-3 min-[900px]:gap-3">{goods.map((one) => <li key={one.id}><ProductCard lang={lang} product={toCard(lang, one)} variant={shell.card} /></li>)}</ul>);
  }
  say();
  return (
    <article className="wrap pt-2 min-[900px]:pt-3" lang={is.lang === lang ? undefined : is.lang}>
      <div className="rounded-card bg-card p-4 shadow-card md:p-8 min-[900px]:py-12"><div className="mx-auto grid max-w-[760px] gap-7">
        <header className="grid gap-2">
          <h1 className="m-0 text-balance font-display text-3xl [overflow-wrap:anywhere]">{is.title}</h1>
          <p className="m-0 text-sm text-mute"><time dateTime={leaf.day}>{dateFormat(intlLocale(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${leaf.day}T12:00:00Z`))}</time>{leaf.sign && <span>. {t(lang, "signed", { who: leaf.sign })}</span>}</p>
        </header>
        {parts.map((one, n) => <Fragment key={n}>{one}</Fragment>)}
      </div></div>
    </article>
  );
}
