// The stage (bos/src/stage): what stands there without a screen card, what our own things are made of, and which model files are read or refused.
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MOST_BYTES, readGlb } from '../src/stage/glb.ts'
import { Stage } from '../src/stage/index.ts'
import { standing, type Role } from '../src/stage/shapes.ts'
import { THINGS, type ThingName } from '../src/stage/things.ts'
import { modelAt } from '../workspace/src/till/goods.ts'
import type { Table } from '../workspace/src/base/model.ts'

const GREY: [number, number, number, number] = [.5, .5, .5, 1], tints: Record<Role, typeof GREY> = { main: GREY, deep: GREY, soft: GREY, gold: GREY, paper: GREY }
/** The smallest model there is: one face, moved up by its place. */
function glb(change: (json: Record<string, unknown>) => void = () => {}): ArrayBuffer {
  const json: Record<string, unknown> = { asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, translation: [0, 2, 0], scale: [2, 2, 2] }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }], materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }, { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' }], bufferViews: [{ byteOffset: 0, byteLength: 36 }, { byteOffset: 36, byteLength: 6 }] }
  change(json)
  const said = JSON.stringify(json), words = new TextEncoder().encode(said.padEnd(Math.ceil(said.length / 4) * 4)), file = new ArrayBuffer(20 + words.length + 8 + 44), view = new DataView(file)
  for (const [n, value] of [0x46546c67, 2, file.byteLength, words.length, 0x4e4f534a].entries()) view.setUint32(n * 4, value, true)
  new Uint8Array(file, 20, words.length).set(words); view.setUint32(20 + words.length, 44, true); view.setUint32(24 + words.length, 0x004e4942, true)
  for (const [n, value] of [0, 0, 0, 1, 0, 0, 0, 1, 0].entries()) view.setFloat32(28 + words.length + n * 4, value, true)
  for (const n of [0, 1, 2]) view.setUint16(28 + words.length + 36 + n * 2, n, true)
  return file
}
describe('the stage', () => {
  it('has the drawn thing there at once, and a model\'s own picture', () => {
    const ours = renderToStaticMarkup(h(Stage, { thing: 'cup' })); expect(ours).toContain('data-thing'); expect(ours).toContain('aria-hidden="true"'); expect(ours).not.toContain('data-live')
    const given = renderToStaticMarkup(h(Stage, { src: '/chair.glb', alt: 'A chair', still: h('img', { src: '/chair.webp', alt: '' }) })); expect(given).toContain('aria-label="A chair"'); expect(given).toContain('/chair.webp')
  })
  it.each(Object.keys(THINGS) as ThingName[])('%s is whole: every corner has a place and a way it looks, and it is light', (name) => {
    const { pieces, reach, middle } = standing(THINGS[name](), tints); let corners = 0
    for (const { at, looks } of pieces) { corners += at.length / 3; expect(at.length).toBe(looks.length); expect(at.length % 9).toBe(0); expect([...at, ...looks].every(Number.isFinite)).toBe(true); for (let n = 0; n < looks.length; n += 3) expect(Math.hypot(looks[n]!, looks[n + 1]!, looks[n + 2]!)).toBeCloseTo(1, 3) }
    expect(corners).toBeLessThan(30_000); expect(reach).toBeGreaterThan(.5); expect(middle.every(Number.isFinite)).toBe(true)
  })
  it('reads a plain model where it stands, and gives a face without one the way it looks', async () => {
    const { pieces: [one], middle, low } = await readGlb(glb()); expect([...one!.at]).toEqual([0, 2, 0, 2, 2, 0, 0, 4, 0]); expect(one!.looks[2]).toBeGreaterThan(0); expect(one!.color).toEqual([1, 0, 0, 1]); expect(middle).toEqual([1, 3, 0]); expect(low).toBe(2)
  })
  it('refuses what it cannot draw, so the picture stays', async () => {
    await expect(readGlb(new ArrayBuffer(10))).rejects.toThrow(); await expect(readGlb(new ArrayBuffer(MOST_BYTES + 1))).rejects.toThrow()
    await expect(readGlb(glb((json) => { json.extensionsRequired = ['KHR_draco_mesh_compression'] }))).rejects.toThrow(/more than this reads/)
    await expect(readGlb(glb((json) => { (json.accessors as { count: number }[])[0]!.count = 40_000_000 }))).rejects.toThrow()
    await expect(readGlb(glb((json) => { json.nodes = [{}] }))).rejects.toThrow(/nothing in it/)
  })
  it('a product has a model only when an address of one stands in its column', () => {
    const table = { sell: { price: 'p', model: 'm' } } as unknown as Table
    expect(modelAt(table, { m: 'https://files.example/chair.glb' })).toBe('https://files.example/chair.glb'); expect(modelAt(table, { m: '/files/chair.glb?v=2' })).toBe('/files/chair.glb?v=2')
    for (const said of ['javascript:alert(1)//x.glb', 'https://files.example/chair.obj', '', undefined, 4]) expect(modelAt(table, { m: said as string })).toBeUndefined()
    expect(modelAt({} as Table, { m: 'https://files.example/chair.glb' })).toBeUndefined()
  })
})
