// origin: a partner's screen, taken over as code and set on the box.
import { cva } from "class-variance-authority";
import { ChevronRight } from "lucide-react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn.ts";
export const seeAllClass = cva(
  "group/see inline-flex min-h-11 max-w-full shrink-0 items-center gap-1.5 text-balance rounded-full text-sm font-semibold leading-tight no-underline transition-[transform,opacity] duration-150 ease-out hover:brightness-95 active:translate-y-px",
  {
    variants: {
      loud: {
        false: "border-4 border-transparent bg-tint bg-clip-padding pl-3 pr-1 text-brand focus-visible:outline-offset-[-2px]",
        true: "bg-brand pl-4.5 pr-1.5 text-on-brand",
      },
    },
    defaultVariants: { loud: false },
  },
);
export const seeAllArrow = cva("grid shrink-0 place-items-center rounded-full bg-card text-brand", {
  variants: { loud: { false: "size-7", true: "size-8" } },
  defaultVariants: { loud: false },
});
type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; loud?: boolean; children: ReactNode };
export function SeeAll({ href, loud = false, className, children, ...rest }: Props) {
  return (
    <a href={href} className={cn(seeAllClass({ loud }), className)} {...rest}>
      {children}
      <span aria-hidden="true" className={seeAllArrow({ loud })}><ChevronRight className="size-3.5" strokeWidth={2.5} /></span>
    </a>
  );
}
