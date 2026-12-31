// origin: siso build. The room a screen from another app stands in: what that app changed in the kit for itself holds while its page is open, and nowhere else.
//   export default room(() => import('…'))      a block's page.tsx
import type { ComponentType } from 'react'
import { KIT_MESSAGES } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import { late } from '../base/late.ts'
import { useBackAfter, useHouseLang, useMarked } from './use-room.ts'
import './room.css'

type Words = Record<string, unknown>
const LANGS = ['en', 'vi'] as const, words = (lang: 'en' | 'vi') => KIT_MESSAGES[lang] as Words
const OURS = { en: { ...words('en') }, vi: { ...words('vi') } }, theirs: Record<'en' | 'vi', Words> = { en: {}, vi: {} }
const put = (all: Record<'en' | 'vi', Words>) => { for (const lang of LANGS) Object.assign(words(lang), all[lang]) }
/** What an app put in place of the kit's own words as it was fetched ("N" for a thousand became "nghìn"): kept aside, and ours put back. */
function takeWords() {
  for (const lang of LANGS) for (const [key, said] of Object.entries(words(lang))) if (OURS[lang][key] !== said) theirs[lang][key] = said
  put(OURS)
}
const ours = () => put(OURS)
export function room(page: () => Promise<{ default: ComponentType<{ path: string[] }> }>) {
  const Page = late(async () => { const all = await page(); takeWords(); return all })
  return function Room({ path }: { path: string[] }) {
    put(theirs)
    useBackAfter(ours)
    useHouseLang(useHouse().lang)
    useMarked()
    return <div className="ws-own-room"><div data-own-page=""><Page path={path} /></div></div>
  }
}
