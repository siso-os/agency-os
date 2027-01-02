// Finds the servers of a business's own blocks where they stand (own.ts says what one is).
// Every Layer 5 `own/*/server.ts` module is wrapped behind `createOwnCompatHost` (default-deny / fail-closed).
/// <reference types="vite/client" />
import { folderOf } from '../own/block.ts'
import { guardOwnDoor, type Door, type OwnCompatManifest, type OwnDoor, type OwnHands } from './own.ts'

type DoorMod = {
  default: Door & { whole?: OwnDoor['whole'] }
  compat?: OwnCompatManifest
  bridge?: OwnDoor['bridge']
  jobs?: OwnDoor['jobs']
  keys?: OwnDoor['keys']
  parts?: OwnDoor['parts']
  links?: string
  plain?: string[]
  hands?: OwnHands
  outways?: OwnDoor['outways']
  facts?: OwnDoor['facts']
  storefront?: OwnDoor['storefront']
}
const OWN_FILES = import.meta.glob<DoorMod>('../../own/*/server.ts', { eager: true })
const CONNECT_FILES = import.meta.glob<DoorMod>('../../connect/*/server.ts', { eager: true })
const LIBRARY_FILES = import.meta.glob<DoorMod>('../../library/server.ts', { eager: true })
const ownNames = new Set(Object.keys(OWN_FILES).map(folderOf))

function toDoor(
  file: string,
  { default: open, compat, bridge, jobs, keys, parts, links, plain, hands, outways, facts, storefront }: DoorMod,
  enforceCompat: boolean,
): [string, OwnDoor] {
  const name = folderOf(file)
  const entry: OwnDoor = {
    open,
    ...(compat ? { compat } : {}),
    ...(bridge ? { bridge } : {}),
    ...(jobs ? { jobs } : {}),
    ...(keys ? { keys } : {}),
    ...(parts ? { parts } : {}),
    ...(links ? { links } : {}),
    ...(plain ? { plain } : {}),
    ...(hands ? { hands } : {}),
    ...(outways ? { outways } : {}),
    ...(facts ? { facts } : {}),
    ...(storefront ? { storefront } : {}),
    ...(open.whole ? { whole: open.whole } : {}),
  }
  return [name, guardOwnDoor(name, entry, { enforceCompat })]
}

const all = (): Record<string, OwnDoor> => Object.fromEntries([
  ...[...Object.entries(CONNECT_FILES), ...Object.entries(LIBRARY_FILES)]
    .filter(([file]) => !ownNames.has(folderOf(file)))
    .map(([file, mod]) => toDoor(file, mod, false)),
  ...Object.entries(OWN_FILES).map(([file, mod]) => toDoor(file, mod, true)),
])

/** The blocks that are on. `OWN_OFF=name,name` leaves a block's server out while its code stays, so an app that answers every address steps aside and the workspace's own pages show. */
export function without<T>(doors: Record<string, T>, off = ''): Record<string, T> {
  const names = off.split(',').map((one) => one.trim()).filter(Boolean), none = names.filter((name) => !Object.hasOwn(doors, name))
  if (none.length) throw new Error(`OWN_OFF names ${none.join(', ')}, and there is no such block here: ${Object.keys(doors).sort().join(', ') || 'none'}`)
  return Object.fromEntries(Object.entries(doors).filter(([name]) => !names.includes(name)))
}
export const ownDoors = (off = process.env.OWN_OFF): Record<string, OwnDoor> => without(all(), off)
