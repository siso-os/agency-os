#!/usr/bin/env node
// origin: siso build. Builds an extension written against `@agency-os/sdk` into the folder a server loads at its start (OWN_BUNDLES):
//   node packs/build.mjs <extension.ts> <folder>      writes <folder>/<id>/extension.mjs and extension.json with its SHA-256
// The same file comes out of the same sources. Whether it may go in is checked here with the very registry the server uses.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRegistry, SDK } from '../bos/workspace/packages/sdk/index.ts'

const SDK_FILE = fileURLToPath(new URL('../bos/workspace/packages/sdk/index.ts', import.meta.url))
export async function buildExtension(entry, folder) {
  if (!existsSync(entry)) throw new Error(`${entry} is not there`)
  const { build } = await import('rolldown')
  const { output } = await build({ input: resolve(entry), platform: 'node', resolve: { alias: { '@agency-os/sdk': SDK_FILE } }, output: { format: 'esm' }, write: false, logLevel: 'silent' })
  if (output.length !== 1) throw new Error('an extension is one file: bring in nothing late')
  const text = output[0].code, outside = [...output[0].imports, ...output[0].dynamicImports].filter((one) => !one.startsWith('node:'))
  if (outside.length) throw new Error(`it still brings in ${outside.join(', ')}`)
  const given = (await import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`)).default, one = typeof given === 'function' ? await given(SDK) : given
  createRegistry().add(one)
  const at = join(folder, one.id), file = { contract: one.contract, id: one.id, version: one.version, entry: 'extension.mjs', sha256: createHash('sha256').update(text).digest('hex') }
  mkdirSync(at, { recursive: true })
  // The file that names the digest goes last: cut short, the server says which one does not fit and opens without it.
  for (const [name, body] of [['extension.mjs', text], ['extension.json', `${JSON.stringify(file, null, 2)}\n`]]) { const part = join(at, `.${name}.part`); try { writeFileSync(part, body); renameSync(part, join(at, name)) } finally { rmSync(part, { force: true }) } }
  return { ...file, folder: at }
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [entry, folder, ...more] = process.argv.slice(2)
  if (!entry || !folder || more.length) { console.error('node packs/build.mjs <extension.ts> <folder>'); process.exitCode = 2 }
  else try { const { id, version, sha256, folder: at } = await buildExtension(entry, folder); console.log(`${id} ${version} ${sha256.slice(0, 12)} -> ${at}`) } catch (error) { console.error(`FAIL ${error.message}`); process.exitCode = 1 }
}
