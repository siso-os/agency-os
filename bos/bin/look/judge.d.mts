export type View = { size: 'phone' | 'tablet' | 'desk'; mode: 'light' | 'dark'; lang: 'en' | 'vi'; id: string }
export type Hit = { page: string; rule: string; place: string; size: string; view: string }
export type Row = { key: string; page: string; rule: string; place: string; size: string; views: string[]; count: number }
export type Said = { place: string; text: string }
export const SIZES: Record<View['size'], { width: number; height: number; hasTouch?: boolean; isMobile?: boolean }>
export const RULES: Record<string, string>
export function viewsOf(asked?: { sizes?: string[]; modes?: string[]; langs?: string[] }): View[]
export function isEnglish(text: string): boolean
export function englishLeft(en: Said[], vi: Said[]): { place: string; size: string }[]
export function gather(hits: Hit[]): Row[]
export function ratchet(allowed: Record<string, number>, rows: Row[]): { fresh: Row[]; gone: string[] }
export function allowedFrom(rows: Row[]): Record<string, number>
export function report(rows: Row[], pages: string[], asked?: { limit?: number }): string
export function where(views: string[]): string
