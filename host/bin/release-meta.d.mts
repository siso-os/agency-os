/** Each file's SHA-256 whose change came home, with the path it has in the kit. */
export function homeOf(dir: string): Record<string, string>
/** What a client's own code has to answer since the release it is on. */
export function movedSince(dir: string, base: string | undefined, options?: { to?: string; oldMoved?: string }): string[]
/** What is wrong with the text, line by line; nothing when it is well. */
export function validateHomeSums(text: string): string[]
export function validateMovedTxt(text: string): string[]
export function validateReleaseMeta(dir: string): { ok: boolean; errors: string[] }
