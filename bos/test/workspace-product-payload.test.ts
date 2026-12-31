import { expect, it } from 'vitest'
import { buildProductPayload, ForbiddenFieldError } from '../workspace/src/masks/products.ts'

it('rejects the batch even when the forbidden field is on a discarded branch, without logging values', () => {
  expect.assertions(3)
  try { buildProductPayload([{ sku: 'good' }, { meta: { supplier_cost: 424242 }, unknown: [{ salesRep: 'private' }] }]) }
  catch (error) {
    expect(error).toBeInstanceOf(ForbiddenFieldError)
    expect(error).toMatchObject({ paths: ['[1].meta.supplier_cost', '[1].unknown[0].salesRep'] })
    expect(String(error) + JSON.stringify(error)).not.toMatch(/424242|private/)
  }
})
it.each(['customerPhone', 'Giá Nhập', 'tax_mm', 'invoice.number', 'supplierEmail', 'hóa đơn', 'contact', 'SĐT', 'unitPrice', 'payment', 'webSiteURL'])('refuses %s before checking units or known fields', name => {
  expect(() => buildProductPayload([{ specs: { [name]: 'x' } }])).toThrow(ForbiddenFieldError)
})
it('keeps only product fields at every depth and cleans codes and text', () => {
  const item = { sku: 'SKU-101', name: 'Blender 1.5L', random_col: 'x', note: 'Call 0900000123', supplier_code: 'rep@example.com', specs: [{ width_mm: 42, stray: 'x', model: 'A $700' }] }
  expect(buildProductPayload([item])).toEqual({
    items: [{ sku: 'SKU-101', name: 'Blender 1.5L', note: 'Call [hidden]', supplier_code: '[hidden]', specs: [{ width_mm: 42, model: 'A [hidden]' }] }],
    droppedFields: ['random_col', 'stray'], redactedCount: 3,
  })
})
it('bounds every array and all nesting, even when those keys would be dropped', () => {
  const nested = (n: number) => Array.from({ length: n }).reduce<Record<string, unknown>>(v => ({ specs: v }), {})
  expect(() => buildProductPayload([nested(8)])).not.toThrow()
  expect(() => buildProductPayload([nested(9)])).toThrow(ForbiddenFieldError)
  expect(() => buildProductPayload([{ meta: Array(51).fill(0) }])).toThrow(ForbiddenFieldError)
  expect(() => buildProductPayload(Array(51).fill({}))).toThrow(ForbiddenFieldError)
})
it('keeps real UUIDs and bounds text only after checking its contents', () => {
  const id = '12345678-9876-4213-9123-012345678901'
  expect(buildProductPayload([{ id, code: 'a'.repeat(400), note: 'b'.repeat(2300) }]).items).toEqual([{ id, code: 'a'.repeat(300), note: 'b'.repeat(2000) }])
})
