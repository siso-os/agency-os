import { ensure } from "./money.ts"

// A single in-memory owner for competing decisions. The SQLite equivalent is a conditional
// UPDATE on the revision inside the business transaction, followed by checking changes().
export class MemoryBook<T> {
  #revision = 0n
  #value: T

  constructor(initial: T) {
    this.#value = structuredClone(initial)
  }

  read() {
    return { revision: this.#revision, value: structuredClone(this.#value) }
  }

  publish(revision: bigint, value: T) {
    ensure(revision === this.#revision, "stale snapshot")
    this.#value = structuredClone(value)
    this.#revision++
  }
}
