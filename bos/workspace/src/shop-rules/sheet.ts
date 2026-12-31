import { label, units } from "./money.ts"

// Local bytes only. No URL, file path, remote provider or network transport.
export interface DocumentExtractor {
  readonly execution: "on-box"
  extract(document: Uint8Array): string
}

export const plainTextExtractor: DocumentExtractor = Object.freeze({
  execution: "on-box",
  extract(document: Uint8Array) {
    if (!(document instanceof Uint8Array)) throw new TypeError("Expected document bytes")
    return new TextDecoder("utf-8", { fatal: true }).decode(document)
  },
})

// The only supported stock sheet is UTF-8 TSV, one code and stock cell per row.
// Check actual bytes before decoding or allocating rows. Reject other formats.
export function supplierSheet(bytes: Uint8Array, previous: readonly string[]) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > 1024 * 1024)
    throw new RangeError("Sheet byte limit")
  let rows = 0, columns = 1
  for (const byte of bytes) {
    if (byte === 9 && ++columns > 2) throw new RangeError("Sheet column limit")
    if (byte === 10) {
      if (++rows > 10000) throw new RangeError("Sheet row limit")
      columns = 1
    }
  }
  if (rows === 10000 && bytes.at(-1) !== 10) throw new RangeError("Sheet row limit")
  const codes = new Set<string>()
  const text = plainTextExtractor.extract(bytes).replace(/\r?\n$/, "")
  const parsed = (text ? text.split(/\r?\n/) : []).map(row => {
    const [code, value] = row.split("\t")
    const sku = label(code)
    if (codes.has(sku) || value === undefined) throw new RangeError("Invalid supplier row")
    codes.add(sku)
    return { sku, stock: value.trim() === "" ? null : units(value.trim()) }
  })
  const prior = new Set(previous.map(label))
  const missing = [...prior].filter(code => !codes.has(code)).length
  return { review: missing * 5 > prior.size, rows: parsed }
}
