// origin: a partner's screen, taken over as code and set on the box.
import { pillClass, type PillLook } from "./pill.tsx";
import { PillRow } from "./pill-row.tsx";
import { cn } from "./cn.ts";
type Props = {
  legend: string;
  /** Its address, its name, and a shorter one for a phone. */ items: readonly { href: string; label: string; short?: string; on: boolean }[];
  surface?: PillLook["surface"];
  lead?: string;
  bleed?: boolean | "end";
  className?: string;
};
export function SortPills({ legend, items, surface, lead, bleed, className }: Props) {
  return (
    <nav aria-label={legend} className={cn("m-0 flex min-w-0 items-center gap-2 border-0 p-0", className)}>
      {lead && <span aria-hidden="true" className="hidden shrink-0 text-sm text-mute md:inline">{lead}</span>}
      <PillRow as="div" bleed={bleed}>
        {items.map(({ href, label, short, on }) => (
          <a key={href + label} href={href} data-ask data-again={`sort ${label}`} aria-current={on ? "true" : undefined} className={pillClass({ kind: "sort", surface })}>
            {short ? <><span className="md:hidden">{short}</span><span className="max-md:hidden">{label}</span></> : label}
          </a>
        ))}
      </PillRow>
    </nav>
  );
}
