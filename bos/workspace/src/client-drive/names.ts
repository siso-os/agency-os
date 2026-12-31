// origin: siso build. The names of a client's files. Alone in its file: the made-up agency gives its files the same names, and its first page fetches this and not the whole drive.
import { stripDiacritics } from '../base/words.ts'

/** A name every system can keep: "Ảnh cưới #1.jpg" is "Anh cuoi -1.jpg". The kept file itself holds on to the name it came with. */
export const safeName = (name: string) => stripDiacritics(name).replace(/[đĐ]/g, (one) => (one === 'đ' ? 'd' : 'D')).replace(/[^A-Za-z0-9._() -]+/g, '-').replace(/\.{2,}/g, '.').replace(/\s+/g, ' ').trim().slice(-120).trim() || 'file'
export const pathOf = (folder: string, name: string) => [...folder.split('/').map((one) => one.trim()).filter(Boolean).map(safeName), safeName(name)].join('/')
