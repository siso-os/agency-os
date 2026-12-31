export const OLDER_KIT: string
export const OLDER_FOLDERS: string[]
export function fetchOlderKit(root: string, asked?: { commit?: string; folders?: string[]; env?: NodeJS.ProcessEnv }): number
export const FIRST_PUBLIC: string | undefined
export function fetchFirstPublic(root: string): void
