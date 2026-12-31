// origin: siso build. What is done with a letter, for the page and for agents alike: a new one, one more language, off it goes, and readers added by hand.
import type { Box } from '../base/box.ts'
import { newId, type Lang } from '../base/model.ts'
import { makeDoc } from '../docs/pages.ts'
import { write } from '../docs/door.ts'
import type { Newsletter, Reader } from './kinds.ts'
import { docFor, freeSlug, LANGS, readerOf } from './letters.ts'

const FIRST: Record<Lang, string> = {
  en: '[Say in one line why you write.]\n\n## [What is new]\n[Two or three lines. A picture says more: put one in here.]\n\n[The button: write a few words on a line of its own and give them a link.]\n\nSee you soon,\n[Your name]',
  vi: '[Một câu: vì sao bạn viết thư này.]\n\n## [Có gì mới]\n[Hai ba câu. Một tấm hình nói nhiều hơn: thêm vào đây.]\n\n[Nút bấm: viết vài chữ trên một dòng riêng rồi gắn đường dẫn.]\n\nHẹn gặp lại,\n[Tên của bạn]',
}
/** The page in Docs that the letters lie under: the one the others are in, or a new one. */
function homeDoc(box: Box, lang: Lang): string {
  for (const one of box.all('newsletter')) for (const id of Object.values(one.docs)) { const up = box.one('doc', box.one('doc', id)?.parent); if (up && !up.bin && !up.only) return up.id }
  return makeDoc(box, { title: { en: 'Letters', vi: 'Thư gửi khách' }[lang], icon: 'Mail:info' }).id
}
export function newLetter(box: Box, title: string, lang: Lang, body?: string): Newsletter {
  return box.together(() => {
    const name = title.trim().slice(0, 140), doc = makeDoc(box, { parent: homeDoc(box, lang), title: name, body: write(body?.trim() || FIRST[lang]) })
    return box.put('newsletter', { id: newId(), docs: { [lang]: doc.id }, whom: 'all', slug: freeSlug(name, box.all('newsletter')), by: box.me, at: Date.now() })
  })
}
/** The page for one more language, with the first one's words in it to go by. */
export function addLetter(box: Box, one: Newsletter, lang: Lang): string {
  const had = box.one('doc', one.docs[lang]); if (had && !had.bin) return had.id
  return box.together(() => { const from = docFor(box, one, lang)?.doc, doc = makeDoc(box, { parent: from?.parent ?? homeDoc(box, lang), title: from?.title ?? '', body: from?.body ?? write(FIRST[lang]) }); box.patch('newsletter', one.id, { docs: { ...one.docs, [lang]: doc.id } }); return doc.id })
}
/** A new one that says the same as an old one. */
export function again(box: Box, one: Newsletter): Newsletter {
  return box.together(() => {
    const docs: Newsletter['docs'] = {}; let title = ''
    for (const lang of LANGS) { const from = box.one('doc', one.docs[lang]); if (!from || from.bin) continue; title ||= from.title; docs[lang] = makeDoc(box, { parent: from.parent ?? homeDoc(box, lang), title: from.title, body: from.body }).id }
    return box.put('newsletter', { id: newId(), docs, whom: one.whom, slug: freeSlug(title || one.slug, box.all('newsletter')), by: box.me, at: Date.now() })
  })
}
/** Those who told us themselves that they want our letters. Whoever left stays away, and nobody stands here twice. */
export function addReaders(box: Box, all: readonly { email: string; name?: string }[], lang: Lang): { added: Reader[]; had: number; left: number } {
  let had = 0, left = 0; const now = Date.now()
  const added = box.together(() => all.flatMap(({ email, name }) => { const old = readerOf(box, email); if (old) { if (old.left) left += 1; else had += 1; return [] } return [box.put('reader', { id: newId(), email: email.toLowerCase(), ...(name ? { name } : {}), lang, how: 'hand', yes: now, by: box.me, at: now })] }))
  return { added, had, left }
}
