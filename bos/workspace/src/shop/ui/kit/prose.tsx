// origin: a partner's screen, taken over as code and set on the box.
import type { Block } from "../../lib/text.ts";
import { cn } from "./cn.ts";
export function Prose({ blocks, lang }: { blocks: Block[]; lang?: string }) {
  return (
    <div className="[&_li]:mb-1.5 [&_li]:max-w-[70ch] [&_p]:mb-3 [&_p]:max-w-[70ch] [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5" lang={lang}>
      {blocks.map((b, i) => b.kind === "ul"
        ? <ul key={i}>{b.items.map((li, j) => <li key={j}>{li}</li>)}</ul>
        : b.kind === "h"
          ? <h3 key={i} className="mb-2.5 mt-7 max-w-[70ch] font-display text-xl font-medium leading-snug">{b.text}</h3>
          : <p key={i}>{b.text}</p>)}
    </div>
  );
}
