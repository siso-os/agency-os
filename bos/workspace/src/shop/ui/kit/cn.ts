// origin: a partner's screen, taken over as code and set on the box.
import { clsx, type ClassValue } from "clsx";
export function cn(...parts: ClassValue[]): string {
  return clsx(parts);
}
