// origin: a partner's screen, taken over as code and set on the box.
import { cva, type VariantProps } from "class-variance-authority";
import { Check } from "lucide-react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn.ts";
export const pillClass = cva(
  "group/pill relative inline-flex h-11 shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border-4 border-transparent bg-clip-padding px-3.5 text-sm leading-none text-ink no-underline transition-[transform,opacity] duration-150 ease-out hover:brightness-95 active:translate-y-px focus-visible:outline-offset-[-2px] has-focus-visible:outline-2 has-focus-visible:outline-offset-[-2px] has-focus-visible:outline-brand aria-disabled:pointer-events-none aria-disabled:opacity-50 has-disabled:cursor-not-allowed has-disabled:opacity-50",
  {
    variants: {
      kind: {
        choice: "[&:is([aria-current=page],[aria-current=true],:has(:checked))]:bg-tint [&:is([aria-current=page],[aria-current=true],:has(:checked))]:pl-2.5 [&:is([aria-current=page],[aria-current=true],:has(:checked))]:font-semibold [&:is([aria-current=page],[aria-current=true],:has(:checked))]:text-brand [&:is([aria-current=page],[aria-current=true],:has(:checked))]:shadow-[inset_0_0_0_1.5px_var(--color-brand)]",
        sort: "[&:is([aria-current=page],[aria-current=true],:has(:checked))]:bg-brand [&:is([aria-current=page],[aria-current=true],:has(:checked))]:font-semibold [&:is([aria-current=page],[aria-current=true],:has(:checked))]:text-on-brand",
      },
      surface: { panel: "bg-well", ground: "bg-card" },
      photo: { true: "pl-1.25", false: "" },
    },
    defaultVariants: { kind: "choice", surface: "panel", photo: false },
  },
);
export type PillLook = VariantProps<typeof pillClass>;
export function PillTick() {
  return <Check aria-hidden="true" strokeWidth={3} className="hidden size-3.5 shrink-0 group-[:is([aria-current=page],[aria-current=true],:has(:checked))]/pill:block" />;
}
export function PillPhoto({ src }: { src: string }) {
  return <img src={src} width={26} height={26} alt="" loading="lazy" decoding="async" className="size-6.5 shrink-0 rounded-full bg-card object-contain p-0.75 group-[:is([aria-current=page],[aria-current=true],:has(:checked))]/pill:hidden" />;
}
type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & Omit<PillLook, "photo"> & {
  href: string;
  photo?: string | null;
  chosen?: boolean;
  children: ReactNode;
};
export function Pill({ href, photo, chosen, kind = "choice", surface, className, children, ...rest }: Props) {
  return (
    <a href={href} aria-current={chosen ? "page" : undefined} className={cn(pillClass({ kind, surface, photo: !!photo }), className)} {...rest}>
      {photo && <PillPhoto src={photo} />}
      {kind === "choice" && <PillTick />}
      {children}
    </a>
  );
}
