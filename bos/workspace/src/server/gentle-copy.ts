// origin: siso build. The backup of a business that people are working in. SQLite writes the whole copy in one go and asks the disk for all of it at the
// end: whoever saves just then waits behind gigabytes. Here a thread makes the copy and the disk is asked for what there is all the while, so that no
// heap builds up. The copy is the same one: whole, from one moment, without what was erased.
import { open } from 'node:fs/promises'
import { Worker } from 'node:worker_threads'

/** So long between two times that the disk is asked for what is written so far. */
const PAUSE = 30
const CODE = `const { workerData } = require('node:worker_threads'), { DatabaseSync } = require('node:sqlite')
const base = new DatabaseSync(workerData.from, { readOnly: true })
try { base.exec('PRAGMA busy_timeout = 5000'); base.prepare('VACUUM INTO ?').run(workerData.to) } finally { base.close() }`

/** `to` is there already and empty: whoever asks made it, for their own eyes only. */
export async function gentleCopy(from: string, to: string): Promise<void> {
  const file = await open(to, 'r+')
  try {
    let over = false
    const thread = new Worker(CODE, { eval: true, workerData: { from, to }, env: {} })
    const made = new Promise<void>((done, fail) => {
      thread.once('error', fail)
      thread.once('exit', (code) => (code ? fail(new Error('The copy was cut off.')) : done()))
    }).finally(() => { over = true })
    // Told to whoever waits below; until then it is not a fault nobody looks at.
    made.catch(() => {})
    try {
      while (!over) {
        await file.datasync()
        await new Promise((done) => setTimeout(done, PAUSE))
      }
    } catch (error) { await thread.terminate(); throw error }
    await made
    await file.sync()
  } finally { await file.close() }
}
