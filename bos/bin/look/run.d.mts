import type { Browser, Page } from 'playwright-core'
import type { Hit, View } from './judge.mjs'
export const PAGE_RULES: string
export function chromePath(): string | undefined
export function launch(args?: string[]): Promise<Browser>
export function open(target: string): Promise<{ address: string; close(): void }>
export function urlOf(address: string, page: string, view: { mode: string; lang: string }): string
export function fileName(page: string): string
/** Waits until the page is drawn and stands still; false while its grey bars are still there at the end. */
export function settle(tab: Page, quiet?: number, most?: number): Promise<boolean>
export function look(asked: { browser: Browser; address: string; pages: string[]; views?: View[]; rules?: string[]; pictures?: string; jobs?: number; press?: boolean; say?: (what: string, always?: boolean) => void }): Promise<Hit[]>
