// origin: siso build. Files that become pages: Markdown, Word, a web page or plain words. Each opens as if it had been written here.
import { BlockNoteEditor } from '@blocknote/core'
import type { Box } from '../base/box.ts'
import { newId, type Doc } from '../base/model.ts'
import { schema } from './blocks.tsx'
import { makeDoc } from './pages.ts'
import { wordHtml } from './word.ts'
import { textOf, type Block } from './write.ts'

const MOST = 20_000_000
export const CAN = '.md,.markdown,.txt,.html,.htm,.docx'
export const canBring = (file: File) => /\.(md|markdown|txt|html?|docx)$/i.test(file.name) && file.size < MOST

/** A picture that came inside the file goes to the workspace's files, bound to its page so page privacy covers the picture too. */
async function keepPictures(box: Box, blocks: Block[], docId: string): Promise<Block[]> {
  return Promise.all(blocks.map(async (one) => {
    const url = String(one.props?.url ?? ''), children = one.children?.length ? await keepPictures(box, one.children, docId) : one.children
    if (!url.startsWith('data:') || !box.source.keepFile) return { ...one, children }
    const file = await (await fetch(url)).blob(), id = newId(); await box.source.keepFile(id, file)
    box.put('file', { id, name: String(one.props?.name || 'picture'), folder: null, type: file.type, size: file.size, by: box.me, at: Date.now(), of: `doc/${docId}` }); return { ...one, props: { ...one.props, url: `kept:${id}` }, children }
  }))
}
/** Makes a page of each and gives them back. The first heading is its name, or else the file's. */
export async function bring(box: Box, files: File[], parent: string | null = null): Promise<Doc[]> {
  const editor = BlockNoteEditor.create({ schema }), made: Doc[] = []
  for (const file of files.filter(canBring)) {
    const word = /\.docx$/i.test(file.name), text = word ? await wordHtml(file) : (await file.text()).replace(/^\uFEFF/, '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
    const all = (word || /\.html?$/i.test(file.name) ? editor.tryParseHTMLToBlocks(text) : editor.tryParseMarkdownToBlocks(text)) as unknown as Block[], [head] = all, named = head?.type === 'heading' && Number(head.props?.level) === 1 ? textOf([{ ...head, children: [] }]) : ''
    const docId = newId()
    made.push(makeDoc(box, { id: docId, parent, title: (named || file.name.replace(/\.\w+$/, '')).slice(0, 200), body: await keepPictures(box, named ? [...(head!.children ?? []), ...all.slice(1)] : all, docId) }))
  }
  return made
}
