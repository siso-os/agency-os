// origin: SISO component library, revision 28ce326f2ae7 packages/ui/packages/siso-charts/src/lib/utils.ts (siso-vendor siso:range-area, 2026-11-07)
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
