// origin: a partner's screen, taken over as code and set on the box.
import { CreditCard, Gift, Headset, MapPin, PackageCheck, ReceiptText, RotateCcw, ShieldCheck, Sparkles, Store, Truck, type LucideIcon } from "lucide-react";
import type { Mark } from "../../settings.ts";
import { cn } from "./cn.ts";
export const DRAWN: Record<Mark | "bag", LucideIcon> = { shield: ShieldCheck, truck: Truck, back: RotateCcw, help: Headset, store: Store, pin: MapPin, paper: ReceiptText, card: CreditCard, gift: Gift, new: Sparkles, bag: PackageCheck };
export function OwnIcon({ mark, className, bare = false }: { mark: Mark | "bag"; className?: string; bare?: boolean }) {
  const Icon = DRAWN[mark] ?? ShieldCheck;
  return bare
    ? <Icon aria-hidden="true" strokeWidth={1.5} className={cn("shrink-0 text-brand-deep", className)} />
    : (
      <span aria-hidden="true" className={cn("grid shrink-0 place-items-center rounded-full bg-tint text-brand-deep", className)}>
        <Icon strokeWidth={1.5} className="size-[52%]" />
      </span>
    );
}
