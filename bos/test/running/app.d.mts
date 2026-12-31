export interface Asked { method: string; url: string; headers: Record<string, string>; who: string | null; size: number }
/** `key` lets in whoever has a pass; `strict` off takes a form from any page; `asked` is what it was asked, as it heard it. */
export function boats(how?: { key?: string; strict?: boolean }): { asked: Asked[]; open(port?: number): Promise<string>; close(): Promise<void> }
