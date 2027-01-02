// origin: siso build. A business's own extensions, built apart and laid beside the core: `<folder>/<id>/extension.json` and the one file it names.
// They are read when the server starts, so a new one needs no new build and every business runs the same core.
//   OWN_BUNDLES=/srv/shop/extensions
// The very bytes that were checked are the ones that run: they are handed to Node as they are, and not read a second time from the disk. A bundle
// has no place on the disk that way, so there is nothing beside it that it could reach into. It is trusted code all the same: it runs in this process.
import { createHash } from 'node:crypto'
import { lstat, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ExtensionRefused, SDK, SDK_CONTRACT, type BundleExport, type BundleManifest, type ExtensionDefinition, type Registry } from '../../packages/sdk/index.ts'
import { fitsPorts } from './ports.ts'

export interface Refused { id: string; code: string; why: string }
const MOST_BYTES = 5_000_000, FILE = /^[\w-][\w.-]*\.m?js$/, KEYS = ['contract', 'entry', 'id', 'sha256', 'version']
/** What is brought in from elsewhere, by the words a built file has for it. */
const BRINGS = /(?:^|[\s;}])(?:import|export)\s*(?:[\w$*{},\s]*?\bfrom\s*)?(['"])([^'"\n]+)\1|\bimport\s*\(\s*(?:(['"])([^'"\n]+)\3)?/g

async function one(folder: string, id: string): Promise<ExtensionDefinition> {
  const no = (code: string, why: string): never => { throw Object.assign(new Error(why), { code }) }
  const at = join(folder, id), plain = async (path: string, what: string) => { const stat = await lstat(path).catch(() => no('MISSING', `${what} is not there`)); if (!stat.isFile()) no('INVALID', `${what} is not a plain file`); if (stat.size > MOST_BYTES) no('INVALID', `${what} is larger than ${MOST_BYTES} bytes`) }
  await plain(join(at, 'extension.json'), 'extension.json')
  let manifest!: BundleManifest
  try { manifest = JSON.parse(await readFile(join(at, 'extension.json'), 'utf8')) as BundleManifest } catch { no('INVALID', 'extension.json cannot be read') }
  if (!manifest || typeof manifest !== 'object' || Object.keys(manifest).sort().join() !== KEYS.join()) no('INVALID', `extension.json says ${KEYS.join(', ')}, and nothing else`)
  if (manifest.contract !== SDK_CONTRACT) no('CONTRACT', `it is written for contract ${String(manifest.contract)}, and this core speaks ${SDK_CONTRACT}`)
  if (manifest.id !== id) no('INVALID', `it stands in the folder ${id} and is called ${String(manifest.id)}`)
  if (typeof manifest.entry !== 'string' || !FILE.test(manifest.entry)) no('INVALID', 'entry is the name of one .js or .mjs file beside it')
  if (typeof manifest.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(manifest.sha256)) no('INVALID', 'sha256 is 64 small hex letters')
  await plain(join(at, manifest.entry), manifest.entry)
  const bytes = await readFile(join(at, manifest.entry))
  if (createHash('sha256').update(bytes).digest('hex') !== manifest.sha256) no('DIGEST', `${manifest.entry} is not the file extension.json was written for`)
  for (const match of bytes.toString('utf8').matchAll(BRINGS)) { const from = match[2] ?? match[4]; if (!from?.startsWith('node:')) no('IMPORT', `it brings in ${from ?? 'something worked out as it runs'}: build everything it needs into the one file`) }
  const given = (await import(/* @vite-ignore */ `data:text/javascript;base64,${bytes.toString('base64')}`) as { default?: BundleExport }).default
  const definition = typeof given === 'function' ? await given(SDK) : given
  if (!definition) no('INVALID', 'its default export is no definition')
  if (definition!.id !== manifest.id || definition!.version !== manifest.version) no('INVALID', `extension.json says ${manifest.id} ${manifest.version}, and the file ${definition!.id} ${definition!.version}`)
  return definition!
}

/** Puts every bundle of a folder into the registry. One that does not fit is left out and named, and stops neither the others nor the start. */
export async function loadBundles(folder: string, registry: Registry): Promise<{ loaded: string[]; refused: Refused[] }> {
  const loaded: string[] = [], refused: Refused[] = []
  const names = (await readdir(folder, { withFileTypes: true })).filter((each) => !each.name.startsWith('.')).sort((a, b) => (a.name < b.name ? -1 : 1))
  for (const each of names) {
    const id = each.name
    try {
      if (!each.isDirectory()) { if (each.isSymbolicLink()) throw Object.assign(new Error('it is a link, not a folder'), { code: 'INVALID' }); continue }
      registry.add(fitsPorts(await one(folder, id))); loaded.push(id)
    } catch (error) {
      refused.push({ id, code: error instanceof ExtensionRefused ? error.code : String((error as { code?: unknown }).code ?? 'FAILED'), why: error instanceof Error ? error.message : String(error) })
    }
  }
  return { loaded, refused }
}
