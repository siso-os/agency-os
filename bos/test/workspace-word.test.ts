// @vitest-environment jsdom
import { Blob as NodeBlob } from 'node:buffer'
import { deflateRawSync } from 'node:zlib'
import { afterAll, expect, it, vi } from 'vitest'
import { wordHtml } from '../workspace/src/docs/word.ts'
import { zipOf } from '../workspace/src/print/zip.ts'

const doc = (words: string) => new TextEncoder().encode(`<w:document xmlns:w="urn:w" xmlns:r="urn:r"><w:body><w:p>${words}</w:p></w:body></w:document>`)
vi.stubGlobal('Blob', NodeBlob)
afterAll(() => { vi.unstubAllGlobals() })
const file = (bytes: Uint8Array<ArrayBuffer>) => new Blob([bytes])
const name = 'word/document.xml'
it('keeps only supported Word links and preserves their labels', async () => {
  const bytes = doc(['a', 'b'].map(id => `<w:hyperlink r:id="${id}"><w:r><w:t>${id}</w:t></w:r></w:hyperlink>`).join(''))
  const rels = '<Relationships><Relationship Id="a" Target="javascript:void(0)"/><Relationship Id="b" Target="https://example.test/"/></Relationships>'
  const zip = zipOf([{ name, bytes }, { name: 'word/_rels/document.xml.rels', bytes: new TextEncoder().encode(rels) }], 0)
  expect(await wordHtml(file(zip))).toBe('<p>a<a href="https://example.test/">b</a></p>')
})

it('bounds the combined size of Word parts before opening them', async () => {
  const zip = zipOf([{ name, bytes: doc('') }, { name: 'word/styles.xml', bytes: new TextEncoder().encode('<styles/>') }], 0)
  await expect(wordHtml(file(zip), doc('').length)).rejects.toThrow(/too big/)
})

it('checks streamed bytes against the declared size of a compressed Word part', async () => {
  const xml = doc('<w:r><w:t>Small</w:t></w:r>'), zip = zipOf([{ name, bytes: deflateRawSync(xml) }], 0)
  const header = new DataView(zip.buffer), at = header.getUint32(zip.length - 6, true)
  header.setUint16(8, 8, true)
  header.setUint16(at + 10, 8, true)
  header.setUint32(at + 24, xml.length - 1, true)
  await expect(wordHtml(file(zip))).rejects.toThrow(/size/)
  header.setUint32(at + 24, xml.length, true)
  expect(await wordHtml(file(zip))).toBe('<p>Small</p>')
})
