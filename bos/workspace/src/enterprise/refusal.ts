/** A rule said no. `code` is for programs and never changes; the message is for a person. */
export class Refusal extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'Refusal'
    this.code = code
  }
}

export function must(ok: unknown, code: string, message: string): asserts ok {
  if (!ok) throw new Refusal(code, message)
}

/** An id as it is stored: not empty, and with nothing around it that would make one person look like two. */
export function idOf(value: unknown, what: string): string {
  must(typeof value === 'string' && value.length > 0 && value.length <= 200 && value === value.trim(), 'BAD_ID', `${what} needs an id without spaces around it`)
  return value
}

/** Whether two ids name one person, however they are written. */
export const sameId = (a: string, b: string): boolean => a.normalize('NFKC').toLowerCase() === b.normalize('NFKC').toLowerCase()

export function clock(value: unknown, what = 'time'): number {
  must(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0, 'BAD_CLOCK', `${what} must be whole milliseconds`)
  return value
}
