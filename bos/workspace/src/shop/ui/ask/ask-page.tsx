// origin: siso build. Where somebody asks the shop something, as a page of its own: the counter, alone. It works without the script.
import { ASK } from "../../ask/words.ts";
import { askHref, type Lang } from "../../lib/now.ts";
import type { ShellData } from "../../lib/shell.ts";
import { ShopCounter, FIELD, FULL, type AskView } from "./counter.tsx";

export { askHref, FIELD, FULL };
export function AskPage({ lang, view, shell }: { lang: Lang; view: AskView; shell: ShellData }) {
  return <div className="ct-page"><h1 className="sr-only">{ASK[lang].title}</h1><div className="ct-stand rounded-block bg-card shadow-card"><ShopCounter lang={lang} view={view} shell={shell} /></div></div>;
}
