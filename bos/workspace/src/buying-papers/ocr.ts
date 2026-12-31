// origin: siso build. Whoever reads a photo or a PDF for this business: a program on its own machine (the reader a Mac has built in, RapidOCR, Tesseract),
// handed in by whoever set the business up, or the one its own server has (`local-ocr.ts`). Without one a picture waits for a person, as before. A reader
// says it works on this machine and gives back words; one that says anything else is never handed a paper.
export interface LocalOcr {
  readonly execution: 'on-box'
  /** The words on it, line under line, the columns two blanks or a tab apart. */ extract(document: Uint8Array, type: string): string | Promise<string>
}
/** A page nobody could read in a minute is left for a person, and so is one with more words than an invoice has. */
const LONGEST = 60_000, MOST_WORDS = 400_000
let reader: LocalOcr | undefined
export const isLocal = (one: unknown): one is LocalOcr => !!one && (one as LocalOcr).execution === 'on-box' && typeof (one as LocalOcr).extract === 'function'
/** Puts a reader in place, or takes it away. */
export function setOcr(one: LocalOcr | undefined): void { if (one !== undefined && !isLocal(one)) throw new TypeError('Only a reader on this machine may read papers.'); reader = one }
export const ocrHere = (): LocalOcr | undefined => reader
/** The reader of the server these pages come from, the machine that keeps the paper anyway. Nothing where there is no server. */
export const servedOcr = (ask: ((paper: Blob) => Promise<Response>) | undefined): LocalOcr | undefined => ask && {
  execution: 'on-box',
  async extract(document, type) {
    const got = await ask(new Blob([document as Uint8Array<ArrayBuffer>], { type })), said = got.ok ? await got.json() as { words?: unknown } : undefined
    return typeof said?.words === 'string' ? said.words : ''
  },
}
/** The words on a picture. `undefined`: no reader, nothing on it, or it fell over; none of them loses the paper. */
export async function wordsOn(document: Uint8Array, type: string, by: LocalOcr | undefined = reader): Promise<string | undefined> {
  if (!isLocal(by) || !document.length) return undefined
  let late: unknown
  try {
    const said = await Promise.race([Promise.resolve(by.extract(document, type)), new Promise<undefined>((done) => { late = setTimeout(done, LONGEST) })])
    return typeof said === 'string' && said.trim() && said.length <= MOST_WORDS ? said : undefined
  } catch { return undefined } finally { clearTimeout(late as number) }
}
