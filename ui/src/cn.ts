// Class names joined, later Tailwind utilities winning over earlier ones (shadcn's cn; both apps had this one).
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
