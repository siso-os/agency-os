// origin: siso build. The words of one job of the bank, for the parts of that job: a page that shows a till carries the till's words and
// not those of the whole bank. `core/i18n.ts` has all of them together, for a host that wants to say any.
import { defineCatalog, getLocale, makeT, useT, type Catalog, type Messages, type Vars } from '@siso-blocks/ui'
import { coreEn, coreVi } from './words.ts'

/* @__NO_SIDE_EFFECTS__ */
export function wordsOf<Vi extends Catalog>(vi: Vi, en: Messages<Vi>) {
  const all = defineCatalog<typeof coreVi & Vi>({ ...coreVi, ...vi }, { ...coreEn, ...en })
  return { useBosT: () => useT(all), bosT: (key: Extract<keyof typeof coreVi | keyof Vi, string>, vars?: Vars) => makeT(all, getLocale())(key, vars) }
}
const shared = /* @__PURE__ */ defineCatalog(coreVi, coreEn)
/** t() for the frame every part is drawn in: loading, empty, refused, offline. */
export const useFrameT = () => useT(shared)
