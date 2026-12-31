// origin: siso build. Whose logo a file is, by what it is called, and the small picture of it a business keeps.
import { foldVi } from '../base/fold.ts'

/** Words people put round a maker's name when they save its logo. */
const ROUND = new Set(['logo', 'logos', 'brand', 'thuong', 'hieu', 'wordmark', 'mark', 'icon', 'official', 'vector', 'svg', 'png', 'rgb', 'cmyk', 'black', 'white', 'color', 'colour', 'dark', 'light', 'transparent', 'final', 'copy', 'new', 'hd'])
const partsOf = (words: string) => foldVi(words).split(/[^a-z0-9]+/).filter(Boolean)

/** "Smeg_logo-2x (1).png" is SMEG's. The whole name has to stand in the file's: "Bo.png" is not Bosch's. Of two that fit the longer one is meant. */
export function brandOf(file: string, names: readonly string[]): string | undefined {
  const said = partsOf(file.replace(/\.[a-z0-9]{2,5}$/i, '')), left = said.filter((one) => !ROUND.has(one) && !/^\d+(x|px|w|h)?\d*$/.test(one)).join('')
  const fits = names.filter((name) => {
    const parts = partsOf(name), whole = parts.join(''); if (!whole) return false
    return whole === left || whole === said.join('') || said.some((_, at) => parts.every((part, n) => said[at + n] === part))
  })
  return fits.sort((a, z) => z.length - a.length)[0]
}

/** The longest side a maker's logo is kept at: sharp at twice the largest place it stands. A house carries all of them, so each is a few kilobytes. */
const KEEP = 260
export async function small(url: string): Promise<string> {
  const picture = new Image(); picture.src = url; await picture.decode()
  const by = Math.min(1, KEEP / Math.max(picture.naturalWidth, picture.naturalHeight)), sheet = document.createElement('canvas'); sheet.width = Math.max(1, Math.round(picture.naturalWidth * by)); sheet.height = Math.max(1, Math.round(picture.naturalHeight * by))
  const ink = sheet.getContext('2d')!; ink.imageSmoothingQuality = 'high'; ink.drawImage(picture, 0, 0, sheet.width, sheet.height)
  return sheet.toDataURL('image/webp', .9)
}
