// origin: siso build. The look this business was given, where it stands: `own/style.json` (../settings/style.ts says what is in it).
/// <reference types="vite/client" />
const FILES = import.meta.glob<unknown>('../../own/style.json', { eager: true, import: 'default' })
export const ownStyle = (): unknown => Object.values(FILES)[0]
