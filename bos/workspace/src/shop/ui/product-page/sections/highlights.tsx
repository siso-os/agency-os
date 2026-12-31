// origin: a partner's screen, taken over as code and set on the box.
import { Check } from "lucide-react";
import { foreign, type Lang } from "../../../lib/now.ts";
export function Highlights({ lang, title, lines }: { lang: Lang; title: string; lines: readonly string[] }) {
  if (!lines.length) return null;
  return (
    <div className="mb-4 rounded-control bg-well px-4 py-3">
      <h3 className="sr-only">{title}</h3>
      <ul className="m-0 grid list-none gap-1.5 p-0 text-sm leading-snug" data-section="highlights" lang={foreign(lang)}>
        {lines.map((l) => (
          <li key={l} className="grid grid-cols-[18px_minmax(0,1fr)] gap-2.5 text-pretty">
            <Check aria-hidden="true" className="mt-0.5 size-[18px] text-brand" strokeWidth={2} />{l}
          </li>
        ))}
      </ul>
    </div>
  );
}
