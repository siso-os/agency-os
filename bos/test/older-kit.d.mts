export const OLDER_KIT: string
export const OLDER_FOLDERS: string[]
export function fetchOlderKit(root: string, asked?: { commit?: string; folders?: string[]; env?: NodeJS.ProcessEnv }): number
