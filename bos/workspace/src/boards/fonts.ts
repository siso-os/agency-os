// origin: siso build. The letters of a board come from this app's own address, never from somebody else's: `bos/vite.mjs` puts the
// engine's font files under board-fonts/. It has to be told before it starts, so whatever draws a board calls `letters` as it loads.
declare global { interface ImportMetaEnv { BASE_URL: string } interface ImportMeta { readonly env: ImportMetaEnv } interface Window { EXCALIDRAW_ASSET_PATH?: string | string[] } }

const VIET = 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB', LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215', MORE = 'U+0100-02AF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AA,U+20AD-20C0,U+2113'
/** What the small pictures are lettered with: family, file, which letters, and how heavy it is. The browser fetches one when a letter of it is drawn. */
export const LETTERS: [family: string, file: string, letters?: string, weight?: string][] = [
  ['Nunito', 'Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTo3j6zbXWjgevT5.woff2', MORE, '500'], ['Nunito', 'Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTs3j6zbXWjgevT5.woff2', VIET, '500'], ['Nunito', 'Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTQ3j6zbXWjgeg.woff2', LATIN, '500'],
  ['Excalifont', 'Excalifont/Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9.woff2', LATIN], ['Virgil', 'Virgil/Virgil-Regular.woff2'], ['Cascadia', 'Cascadia/CascadiaCode-Regular.woff2'], ['Lilita One', 'Lilita/Lilita-Regular-i7dPIFZ9Zz-WBtRtedDbYEF8RXi4EwQ.woff2', LATIN], ['Comic Shanns', 'ComicShanns/ComicShanns-Regular-279a7b317d12eb88de06167bd672b4b4.woff2', LATIN],
]
let told = false
export function letters() {
  if (told || typeof FontFace === 'undefined') return
  told = true
  const home = new URL(`${import.meta.env.BASE_URL}board-fonts/`, document.baseURI).href
  window.EXCALIDRAW_ASSET_PATH = home
  for (const [family, file, unicodeRange, weight = '400'] of LETTERS) document.fonts.add(new FontFace(family, `url(${home}fonts/${file}) format('woff2')`, { display: 'swap', weight, ...(unicodeRange ? { unicodeRange } : {}) }))
}
