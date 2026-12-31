/** The backup tools are plain JavaScript that also runs without this app. These are the parts of them the app takes. */
declare module '*/read-offsite-status.mjs' {
  export function readOffsiteStatus(file: string | undefined, how?: { maxAgeSec?: number; nowMs?: number }): { ok: boolean; code: string; line: string; checkedAt: string | null; restored?: number }
}
declare module '*/ops/restore/hold.mjs' {
  export const HOLD: 'OUTBOUND_PAUSED.json'
  export function localHold(file: string): string | null
  export function pauseRestore(data: string): void
}
