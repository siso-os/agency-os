import type { LucideIcon } from "lucide-react";

/** Decorative icon. Put the accessible name on the enclosing control. */
export function Icon({ icon: Mark, size = 16, className }: { icon: LucideIcon; size?: 14 | 16 | 18 | 20; className?: string }) {
  return <Mark size={size} strokeWidth={1.6} className={className} aria-hidden="true" />;
}
