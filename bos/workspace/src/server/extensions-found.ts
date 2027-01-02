// origin: siso build. Finds the packs that were laid in `packages/`, and the modules that declare themselves, where they stand. A folder with an `extension.ts` is all it takes, and no list is
// kept here: a business that was not given a pack runs the same core, to the byte, as one that was.
/// <reference types="vite/client" />
import { createRegistry, type ExtensionDefinition, type Registry } from '../../packages/sdk/index.ts'
import { LIST } from '../hands/mcp.ts'
import { fitsPorts } from './ports.ts'

const FOUND = import.meta.glob<{ default: ExtensionDefinition }>(['../../packages/*/extension.ts', '../*/extension.ts'], { eager: true })
/** A registry with every pack in it. One of ours that does not fit stops the start: it was built with this core. */
export function extensionsHere(more: readonly ExtensionDefinition[] = []): Registry {
  const registry = createRegistry({ tools: LIST.map((one) => one.name) })
  for (const file of Object.keys(FOUND).sort()) registry.add(fitsPorts(FOUND[file]!.default))
  for (const one of more) registry.add(fitsPorts(one))
  return registry
}
