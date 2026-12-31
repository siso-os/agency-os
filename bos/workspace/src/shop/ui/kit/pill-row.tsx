// origin: a partner's screen, taken over as code and set on the box.
import { Children, type ReactNode } from "react";
import { cn } from "./cn.ts";
type Props = {
  label?: string;
  as?: "ul" | "div";
  wrap?: boolean;
  bleed?: boolean | "end";
  className?: string;
  hook?: string;
  children: ReactNode;
};
export function PillRow({ label, as = "ul", wrap = false, bleed = false, className, hook, children }: Props) {
  const row = cn(
    "m-0 flex min-w-0 list-none items-center overflow-x-auto p-0 [scrollbar-width:none] mask-r-from-[calc(100%-2rem)] after:block after:w-8 after:shrink-0 after:content-['']",
    bleed === true ? "-ml-[var(--pad)] pl-[calc(var(--pad)-4px)]" : "ml-[-4px]",
    bleed ? "-mr-[var(--pad)]" : "mr-[-4px]",
    wrap ? "md:mx-[-4px] md:flex-wrap md:overflow-visible md:px-0 md:mask-none md:after:hidden"
      : bleed && "md:ml-[-4px] md:mr-[calc(-1*var(--pad))] md:pl-0 md:mask-r-from-[calc(100%-var(--pad))] md:after:w-[calc(var(--pad)-4px)]",
    className,
  );
  const data = hook ? { [`data-${hook}`]: true } : {};
  if (as === "div") return <div className={row} data-rail {...data}>{children}</div>;
  return (
    <ul className={row} aria-label={label} data-rail {...data}>
      {Children.toArray(children).map((c, i) => <li key={i} className="flex shrink-0">{c}</li>)}
    </ul>
  );
}
