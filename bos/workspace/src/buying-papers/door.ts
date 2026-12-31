// origin: siso build. The door of the server to the reader on its own machine: a page sends a paper, and gets the words on it; or the
// names on a supplier's paper, and gets them in the language of the house. Nothing is written down.
// It answers at once and sends the words when they are there, so a paper that takes half a minute never holds up what others save meanwhile.
import type { ModuleRequest } from '../base/server-kind.ts'
import type { Language } from '../translate/index.ts'

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
/** Answers now, and says `value` once it is there. */
const later = (value: Promise<unknown>) => new Response(new ReadableStream<Uint8Array>({ async start(line) { line.enqueue(new TextEncoder().encode(JSON.stringify(await value))); line.close() } }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
const MOST_NAMES = 60, LONGEST_NAME = 300, ALL = 55_000
let asking = false

export const requests: ModuleRequest[] = [{
  method: 'POST',
  path: '/modules/files/words',
  who: 'person',
  raw: true,
  async run({ bytes }) {
    const reader = await import('./local-ocr.ts').catch(() => undefined), stand = await reader?.ocrStand()
    if (!reader || !stand || !(stand.words || stand.pictures)) return { response: json({ why: 'unavailable' }, 501) }
    if (!bytes?.length || !reader.whatIs(bytes)) return { response: json({ why: 'type' }, 415) }
    const words = Promise.resolve(reader.localOcr().extract(bytes, '')).then((said) => ({ words: said }), (error: unknown) => ({ why: error instanceof reader.LocalOcrError ? error.why : 'failed' }))
    return { response: later(words) }
  },
}, {
  method: 'POST',
  path: '/modules/files/translate',
  who: 'person',
  async run({ body, here }) {
    const { languageOf, translatorHere } = await import('../translate/index.ts'), one = translatorHere((name) => process.env[name]); if (!one) return { response: json({ why: 'unavailable' }, 501) }
    const names = body.names, to: Language = here.one('house', 'house')?.lang === 'vi' ? 'vi' : 'en'
    if (!Array.isArray(names) || !names.length || names.length > MOST_NAMES || !names.every((name): name is string => typeof name === 'string' && name.length <= LONGEST_NAME)) return { response: json({ why: 'names' }, 400) }
    if (asking) return { response: json({ why: 'busy' }, 503) }
    asking = true
    // One after another, for one model answers one at a time. A name it got wrong is left as it was: `null`.
    const all = (async () => { const until = Date.now() + ALL, out: (string | null)[] = []; for (const text of names) out.push(Date.now() > until ? null : await one.translate({ text, from: languageOf(text), to }).catch(() => null)); return { names: out } })().finally(() => { asking = false })
    return { response: later(all) }
  },
}]
