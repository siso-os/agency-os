/// <reference types="node" />
// origin: siso build. Opens photos on a Node server: each on a thread of its own, which is ended when it takes too long, so no file can hold the business up or bring it down.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { CODES, type Code, type Codes, type Photos, type Small } from '../found/open.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
/** Beside the server once it is built (`dev.mjs`), else in the package it comes in. */
function fileOf(name: Code): string | undefined {
  const near = join(HERE, name); if (existsSync(near)) return near
  try { return createRequire(import.meta.url).resolve(CODES[name]) } catch { return undefined }
}
export interface Limits { /** Dots, read from the head of the file before it is opened. */ most?: number; /** Milliseconds for one photo. */ within?: number }
/** Nothing: a file it needs is not there, and a shared page keeps its plain photo. */
export function openPhotos({ most = 40_000_000, within = 10_000 }: Limits = {}): Photos | undefined {
  const names = Object.keys(CODES) as Code[], files = names.map(fileOf), thread = [join(HERE, 'photo-thread.js'), join(HERE, '../found/photo-thread.ts')].find((one) => existsSync(one))
  if (!thread || files.some((one) => !one)) return undefined
  let read: Promise<Codes> | undefined
  const codes = () => (read ??= Promise.all(files.map(async (one) => WebAssembly.compile(await readFile(one!)))).then((all) => Object.fromEntries(names.map((name, n) => [name, all[n]!])) as Codes))
  /** One thread, one photo, one answer; it is ended when it takes too long. */
  async function alone<T>(what: { bytes: Uint8Array; side?: number; edge?: number; wide?: number }): Promise<T | undefined> {
    const one = new Worker(thread!, { workerData: { ...what, codes: await codes(), most }, env: {} })
    return new Promise<T | undefined>((done) => {
      const over = (said?: T) => { clearTimeout(late); done(said); void one.terminate() }, late = setTimeout(over, within)
      one.once('message', over); one.once('error', () => over()); one.once('exit', () => over())
    })
  }
  return {
    small: (bytes, side, edge) => alone<Small>({ bytes, side, edge }),
    fit: (bytes, wide) => alone<Uint8Array<ArrayBuffer>>({ bytes, wide }),
    write: async (sheet) => (await import('../found/open.ts')).write(sheet, await codes()),
  }
}
