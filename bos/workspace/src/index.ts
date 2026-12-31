// origin: siso build. The workspace, for an app: open it on a source, hand it to <Workspace>, add your own modules.
export { Workspace, openWorkspace, type WorkspaceProps } from './os.tsx'
export { begin } from './begin.tsx'
export { modulesFor } from './all.tsx'
export type { Found, Module, Start } from './modules.tsx'
export type { Doorman } from './door.tsx'
export { bare } from './bare.ts'
export { sample } from './sample.ts'
export { withTables } from './templates/make.ts'
export { LISTED as READY_TABLES } from './templates/list.ts'
export { READY as READY_BUSINESSES } from './ready/list.ts'
/** What a workspace opens with, plus one of the ready-made businesses. */
export const withReady: typeof import('./ready/open.ts')['withReady'] = async (...given) => (await import('./ready/open.ts')).withReady(...given)
export const withScreens = async (...given: Parameters<typeof import('./hands/screen.ts')['withScreens']>) => (await import('./hands/screen.ts')).withScreens(...given)
export { browserSource, memorySource } from './base/browser.ts'
export { Do, DoFiles, DoLink } from './base/do.tsx'
export { late } from './base/late.ts'
export { serverSource } from './base/server.ts'
export { Box, useAll, useBox, useHouse, useMe, useOne, usePeople } from './base/box.ts'
export * from './base/model.ts'
