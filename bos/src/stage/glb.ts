// origin: siso build. Reads one 3D model file (.glb) into lists a screen card can draw: where each corner is, which way it looks, its colour and its picture.
// Only what plain models need. A file that needs more (squeezed corners, bones) says so, and the still picture stays.

/** One piece of a model: all of it in one colour or one picture. */
export interface Piece { at: Float32Array; looks: Float32Array; uv?: Float32Array; tint?: Float32Array; color: [number, number, number, number]; picture?: ImageBitmap; /** How much of the light comes back as one bright place. */ gloss?: number }
export interface Model { pieces: Piece[]; /** The middle of it, and how far its furthest corner is from there. */ middle: [number, number, number]; reach: number; /** Its lowest point. */ low: number }
export const MOST_BYTES = 6_000_000, MOST_CORNERS = 900_000

type Json = { extensionsRequired?: string[]; scene?: number; scenes?: { nodes?: number[] }[]; nodes?: Node[]; meshes?: { primitives: Prim[] }[]; accessors?: Accessor[]; bufferViews?: { byteOffset?: number; byteLength: number; byteStride?: number }[]; materials?: Material[]; textures?: { source?: number }[]; images?: { bufferView?: number; mimeType?: string }[] }
interface Node { mesh?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }
interface Prim { attributes: Record<string, number>; indices?: number; material?: number; mode?: number; extensions?: object }
interface Accessor { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean; sparse?: object }
interface Material { pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: { index: number } } }

const WIDE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, PLAIN = new Set(['KHR_materials_unlit'])
const one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const times = (a: number[], b: number[]) => one.map((_, n) => { const c = n >> 2, r = n & 3; return a[r]! * b[c * 4]! + a[r + 4]! * b[c * 4 + 1]! + a[r + 8]! * b[c * 4 + 2]! + a[r + 12]! * b[c * 4 + 3]! })
function placeOf({ matrix, translation: [x = 0, y = 0, z = 0] = [], rotation: [a = 0, b = 0, c = 0, d = 1] = [], scale: [i = 1, j = 1, k = 1] = [] }: Node) {
  return matrix ?? [(1 - 2 * (b * b + c * c)) * i, 2 * (a * b + c * d) * i, 2 * (a * c - b * d) * i, 0, 2 * (a * b - c * d) * j, (1 - 2 * (a * a + c * c)) * j, 2 * (b * c + a * d) * j, 0, 2 * (a * c + b * d) * k, 2 * (b * c - a * d) * k, (1 - 2 * (a * a + b * b)) * k, 0, x, y, z, 1]
}

export async function readGlb(file: ArrayBuffer): Promise<Model> {
  const view = new DataView(file)
  if (file.byteLength > MOST_BYTES || file.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) throw new Error('not a model')
  const long = view.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, long))) as Json, from = 20 + long + 8
  if (json.extensionsRequired?.some((name) => !PLAIN.has(name))) throw new Error('needs more than this reads')
  const slice = (n: number) => { const { byteOffset = 0, byteLength } = json.bufferViews![n]!; return new Uint8Array(file, from + byteOffset, byteLength) }
  const numbers = (n: number) => {
    const { bufferView, byteOffset = 0, componentType: kind, count, type, normalized, sparse } = json.accessors![n]!, wide = WIDE[type]!, size = BYTES[kind]!, out = new Float32Array(count * wide)
    if (bufferView === undefined || sparse) throw new Error('needs more than this reads')
    if (out.length > MOST_CORNERS * 3) throw new Error('too heavy')
    const held = json.bufferViews![bufferView]!, start = from + (held.byteOffset ?? 0) + byteOffset, step = held.byteStride ?? size * wide
    const read = kind === 5126 ? 'getFloat32' : kind === 5125 ? 'getUint32' : kind === 5123 ? 'getUint16' : kind === 5122 ? 'getInt16' : kind === 5121 ? 'getUint8' : 'getInt8', most = !normalized ? 1 : kind === 5121 ? 255 : kind === 5123 ? 65535 : kind === 5120 ? 127 : kind === 5122 ? 32767 : 1
    for (let i = 0; i < count; i++) for (let w = 0; w < wide; w++) out[i * wide + w] = view[read](start + i * step + w * size, true) / most
    return out
  }
  const pictures = new Map<number, Promise<ImageBitmap>>()
  const pictureOf = (index: number | undefined) => {
    const source = index === undefined ? undefined : json.textures?.[index]?.source, image = source === undefined ? undefined : json.images?.[source]
    if (source === undefined || image?.bufferView === undefined) return undefined
    if (!pictures.has(source)) pictures.set(source, createImageBitmap(new Blob([slice(image.bufferView)], { type: image.mimeType ?? 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
    return pictures.get(source)
  }
  const pieces: Piece[] = [], least = [Infinity, Infinity, Infinity], most = [-Infinity, -Infinity, -Infinity]
  const add = async ({ attributes, indices, material, mode = 4 }: Prim, place: number[]) => {
    if (mode !== 4 || attributes.POSITION === undefined) return
    const at = numbers(attributes.POSITION), order = indices === undefined ? Float32Array.from({ length: at.length / 3 }, (_, n) => n) : numbers(indices)
    if (order.length > MOST_CORNERS) throw new Error('too heavy')
    const spread = (values: Float32Array, wide: number) => { const out = new Float32Array(order.length * wide); for (let n = 0; n < order.length; n++) for (let w = 0; w < wide; w++) out[n * wide + w] = values[order[n]! * wide + w]!; return out }
    const corners = spread(at, 3), out = new Float32Array(corners.length), looks = new Float32Array(corners.length), given = attributes.NORMAL === undefined ? undefined : spread(numbers(attributes.NORMAL), 3)
    for (let n = 0; n < corners.length; n += 3) for (let r = 0; r < 3; r++) {
      const put = place[r]! * corners[n]! + place[r + 4]! * corners[n + 1]! + place[r + 8]! * corners[n + 2]! + place[r + 12]!
      out[n + r] = put; least[r] = Math.min(least[r]!, put); most[r] = Math.max(most[r]!, put)
      if (given) looks[n + r] = place[r]! * given[n]! + place[r + 4]! * given[n + 1]! + place[r + 8]! * given[n + 2]!
    }
    // No word on which way it looks: straight out of each face.
    if (!given) for (let n = 0; n < out.length; n += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = out.subarray(n, n + 9) as unknown as number[], ux = bx! - ax!, uy = by! - ay!, uz = bz! - az!, vx = cx! - ax!, vy = cy! - ay!, vz = cz! - az!, face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      for (let k = 0; k < 9; k++) looks[n + k] = face[k % 3]!
    }
    const dress = material === undefined ? undefined : json.materials?.[material]?.pbrMetallicRoughness, picture = await pictureOf(dress?.baseColorTexture?.index), painted = attributes.COLOR_0 === undefined ? undefined : { wide: WIDE[json.accessors![attributes.COLOR_0]!.type]!, values: numbers(attributes.COLOR_0) }
    const [r = 1, g = 1, b = 1, a = 1] = dress?.baseColorFactor ?? []
    pieces.push({ at: out, looks, color: [r, g, b, a], ...(picture && attributes.TEXCOORD_0 !== undefined ? { picture, uv: spread(numbers(attributes.TEXCOORD_0), 2) } : {}), ...(painted ? { tint: spread(painted.wide === 3 ? painted.values : Float32Array.from({ length: painted.values.length / 4 * 3 }, (_, n) => painted.values[Math.floor(n / 3) * 4 + n % 3]!), 3) } : {}) })
  }
  const walk = async (n: number, over: number[], deep: number): Promise<void> => { const node = json.nodes![n]!, place = times(over, placeOf(node)); if (deep > 24) return; for (const prim of node.mesh === undefined ? [] : json.meshes![node.mesh]!.primitives) await add(prim, place); for (const child of node.children ?? []) await walk(child, place, deep + 1) }
  for (const root of json.scenes?.[json.scene ?? 0]?.nodes ?? json.nodes?.map((_, n) => n) ?? []) await walk(root, one, 0)
  if (!pieces.length) throw new Error('nothing in it')
  const middle = least.map((low, n) => (low + most[n]!) / 2) as Model['middle']
  let reach = 0
  for (const { at } of pieces) for (let n = 0; n < at.length; n += 3) reach = Math.max(reach, Math.hypot(at[n]! - middle[0], at[n + 1]! - middle[1], at[n + 2]! - middle[2]))
  return { pieces, middle, reach, low: least[1]! }
}
