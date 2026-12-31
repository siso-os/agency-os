// origin: siso build. Finds a business's own blocks where they stand: a folder in `own/` is all it takes, no list to keep.
/// <reference types="vite/client" />
import { folderOf, made, type Block, type Lang, type MakeBlock } from './block.ts'

const OWN_FILES = import.meta.glob<{ default: MakeBlock }>('../../own/*/block.tsx', { eager: true })
const CONNECT_FILES = import.meta.glob<{ default: MakeBlock }>('../../connect/*/block.tsx', { eager: true })
const LIBRARY_FILES = import.meta.glob<{ default: MakeBlock }>('../../library/block.tsx', { eager: true })
const ownNames = new Set(Object.keys(OWN_FILES).map(folderOf))
const FILES = {
  ...Object.fromEntries([...Object.entries(CONNECT_FILES), ...Object.entries(LIBRARY_FILES)].filter(([file]) => !ownNames.has(folderOf(file)))),
  ...OWN_FILES,
}
/** The names of what this business has of its own. */
export const OWN: ReadonlySet<string> = new Set(Object.keys(FILES).map(folderOf))
export const ownBlocks = (lang: Lang): Block[] => made(FILES, lang)
