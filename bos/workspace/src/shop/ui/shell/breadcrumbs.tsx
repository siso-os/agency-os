// origin: a partner's screen, taken over as code and set on the box.
import type { Lang } from "../../lib/now.ts";
import { t } from "../../lib/i18n.ts";
import { cn } from "../kit/cn.ts";
export type Crumb = { name: string; href: string };
const SLASH = "before:text-line-strong before:content-['/'_/_'']";
export function Breadcrumbs({ lang, crumbs }: { lang: Lang; crumbs: Crumb[] }) {
  return (
    <nav className="wrap" aria-label={t(lang, "breadcrumb")} data-crumbs>
      <ol className="relative m-0 flex list-none items-center gap-x-2 overflow-x-auto whitespace-nowrap p-0 pt-2 text-sm text-mute [scrollbar-width:none] mask-r-from-[calc(100%-2rem)] after:block after:w-8 after:shrink-0 after:content-['']">
        {crumbs.map((c, i) => i < crumbs.length - 1 ? (
          <li key={c.href} className={cn("flex shrink-0 items-center gap-2", i > 0 && SLASH)}>
            <a href={c.href} className="inline-flex min-h-11 min-w-11 items-center justify-center text-mute no-underline underline-offset-[3px] hover:text-ink hover:underline">{c.name}</a>
          </li>
        ) : (
          <li key={c.href} aria-current="page" className={cn("flex shrink-0 items-center gap-2", i > 0 && SLASH)}>
            <span>{c.name}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}
