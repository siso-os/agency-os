// origin: siso build. Shared deputy AI rules used by both the connected AI (`/mcp`) and the built-in assistant.
// Pure against Box: zero UI, zero partner names. Never sets a selling price, never changes SKU, never grants sellers access.
import type { OwnAiRules } from '../apps/names.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Lang } from '../base/kind.ts'
import type { Field, Job, Person, Row, Table } from '../base/model.ts'
import { textIn, type Thing } from '../goods/door.ts'
import { limitsOf, seesCell } from '../roles/api.ts'
import { isOwnAiDeputy } from './own-ai-policy.ts'

export const DEPUTY_CONTENT_FIELDS = new Set(['description', 'specs', 'highlights', 'photos', 'seoTitle', 'seoDescription'])
export const DEPUTY_EXTRA_FIELDS = new Set(['name', 'group', 'category', 'barcode', 'brandCode', 'mpn', 'model', 'family', 'variants'])
export const DEPUTY_AI_TOOLS = new Set([
  'price.change',
  'product.create_proposal',
  'product.edit',
  'supplier_match.propose',
  'supplier_match.approve',
  'supplier_match.refuse',
  'deputy_product_edit',
  'deputy_supply',
])
export const DEPUTY_ASSISTANT_TOOLS = new Set(['deputy_product_edit', 'deputy_supply'])

const BARCODE_HEADINGS = ['barcode', 'bar code', 'ma vach', 'ean', 'ean13', 'ean 13', 'gtin', 'upc']
const MPN_HEADINGS = ['brand code', 'brandcode', 'ma hang sx', 'ma nsx', 'mpn', 'manufacturer code', 'ma nha san xuat']
const MODEL_HEADINGS = ['model', 'mau ma']
const CLOSED_KEY_NAMES = new Set([
  'sku', 'code', 'ma', 'ma hang', 'ma san pham', 'ma sp',
  'brand', 'thuong hieu', 'hang',
  'unit', 'don vi', 'don vi tinh', 'dvt',
  'conversion', 'quy doi', 'pack', 'least',
  'supplier', 'nha cung cap',
  'price', 'sellingprice', 'selling price', 'gia', 'gia ban', 'was', 'channels',
  'cost', 'gia von', 'giavon', 'margin', 'floor', 'gia san',
  'stock', 'qty', 'quantity', 'ton kho', 'ton',
])

const pick = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)
const cleanNorm = (value: string) => value.trim().replace(/\s+/g, ' ').toUpperCase()
const foldKey = (value: string) => fold(value).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()

export function isValidDeputyPhotoUrl(raw: string): boolean {
  const url = raw.trim()
  if (!url || url.length > 500 || /[\s\\<>"']/.test(url)) return false
  if (url.startsWith('/')) return !url.startsWith('//')
  if (!URL.canParse(url)) return false
  const parsed = new URL(url)
  return parsed.protocol === 'https:' && !parsed.username && !parsed.password
}

/** True only when the built-in assistant runs on behalf of an active non-owner deputy with `ownAi.on` and `deputyDirect !== false`. */
export function isDeputyAssistant(box: Pick<Box, 'one'>, who: string, job?: Pick<Job, 'by'>): boolean {
  const rules: OwnAiRules | undefined = box.one('house', 'house')?.ownAi
  if (!rules?.on || rules.deputyDirect === false) return false
  const actor = box.one('person', who)
  if (!actor || actor.left) return false
  const principal = actor.agent ? box.one('person', job?.by ?? actor.boss) : actor
  if (!principal || principal.left || principal.agent || principal.access === 'owner' || principal.access === 'guest') return false
  return isOwnAiDeputy(principal, rules)
}

/** True when a built-in assistant undo caller is allowed the 7-day deputy undo window. */
export function isDeputyUndoPrincipal(box: Pick<Box, 'one'>, who: string, deed: { tool: string; job?: string }): boolean {
  if (!DEPUTY_AI_TOOLS.has(deed.tool)) return false
  const rules: OwnAiRules | undefined = box.one('house', 'house')?.ownAi
  if (!rules?.on) return false
  const actor = box.one('person', who)
  if (!actor || actor.left) return false
  const job = deed.job ? box.one('job', deed.job) : undefined
  const principal = actor.agent ? box.one('person', job?.by ?? actor.boss) : actor
  return isOwnAiDeputy(principal, rules)
}

export function blockedFieldIds(table: Table): Set<string> {
  return new Set([
    table.fields[0]?.id,
    table.sell?.price,
    table.sell?.was,
    table.sell?.code,
    table.sell?.brand,
    table.sell?.group,
    table.sell?.online,
    table.stock?.cost,
    table.stock?.field,
    table.stock?.low,
    table.stock?.full,
    table.stock?.pack,
    table.stock?.least,
    table.stock?.unit,
    ...(table.sell?.channels ?? []).map((one) => one.field),
  ].filter((id): id is string => !!id))
}

export function mapContentField(table: Table, key: string): Field | undefined {
  const blocked = blockedFieldIds(table)
  const byMatch = (pred: (f: Field, name: string) => boolean) => table.fields.find((f) => !blocked.has(f.id) && pred(f, fold(f.name)))
  if (key === 'description') return (table.sell?.words && !blocked.has(table.sell.words) ? table.fields.find((f) => f.id === table.sell!.words) : undefined) ?? byMatch((f, n) => (f.type === 'long' || f.type === 'text') && (n.includes('mo ta') || n.includes('description') || n.includes('words')))
  if (key === 'photos') return (table.sell?.picture && !blocked.has(table.sell.picture) ? table.fields.find((f) => f.id === table.sell!.picture) : undefined) ?? byMatch((f) => f.type === 'picture')
  if (key === 'highlights') return byMatch((f, n) => (f.type === 'long' || f.type === 'text') && (n.includes('noi bat') || n.includes('highlight')))
  if (key === 'seoTitle') return byMatch((f, n) => (f.type === 'text' || f.type === 'long') && (n.includes('seo title') || n.includes('tieu de seo')))
  if (key === 'seoDescription') return byMatch((f, n) => (f.type === 'text' || f.type === 'long') && (n.includes('seo desc') || n.includes('mo ta seo')))
  return undefined
}

export function findBarcodeField(table: Table): Field | undefined {
  const blocked = blockedFieldIds(table)
  return table.fields.find((f) => {
    if (blocked.has(f.id) || (f.type !== 'text' && f.type !== 'number')) return false
    const n = foldKey(f.name)
    return BARCODE_HEADINGS.some((phrase) => n === phrase || n.includes(phrase))
  })
}

export function findMpnField(table: Table): Field | undefined {
  const blocked = blockedFieldIds(table)
  return table.fields.find((f) => {
    if (blocked.has(f.id) || f.type !== 'text') return false
    const n = foldKey(f.name)
    return MPN_HEADINGS.some((phrase) => n === phrase || n.includes(phrase))
  })
}

export function findModelField(table: Table): Field | undefined {
  const blocked = blockedFieldIds(table)
  if (table.sell?.model && !blocked.has(table.sell.model)) {
    const exact = table.fields.find((f) => f.id === table.sell!.model && f.type === 'text')
    if (exact) return exact
  }
  return table.fields.find((f) => {
    if (blocked.has(f.id) || f.type !== 'text') return false
    const n = foldKey(f.name)
    return MODEL_HEADINGS.some((phrase) => n === phrase || n.includes(phrase))
  })
}

export function buildBarcodeIndex(box: Pick<Box, 'all'>, table: Table, field: Field): Map<string, Row> {
  const index = new Map<string, Row>()
  for (const row of box.all('row')) {
    if (row.bin || row.table !== table.id) continue
    const raw = row.values[field.id]
    if (raw === undefined || raw === null) continue
    const norm = cleanNorm(String(raw))
    if (norm && !index.has(norm)) index.set(norm, row)
  }
  return index
}

export interface BarcodeHolder { id: string; code: string; name: string }

export function findBarcodeHolder(
  box: Pick<Box, 'all'>,
  table: Table,
  field: Field,
  excludeRowId: string,
  barcode: string,
  precomputed?: Map<string, Row>,
): BarcodeHolder | undefined {
  const norm = cleanNorm(barcode)
  if (!norm) return undefined
  const hit = precomputed ? precomputed.get(norm) : box.all('row').find((r) => !r.bin && r.table === table.id && r.id !== excludeRowId && cleanNorm(String(r.values[field.id] ?? '')) === norm)
  if (!hit || hit.id === excludeRowId || hit.bin) return undefined
  const nameField = table.fields[0]?.id
  const codeField = table.sell?.code
  return {
    id: hit.id,
    code: codeField ? String(hit.values[codeField] ?? '').trim() || hit.id : hit.id,
    name: nameField ? String(hit.values[nameField] ?? '').trim() || hit.id : hit.id,
  }
}

function resolveFieldValue(field: Field, raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (field.type === 'choice') {
    const options = field.options ?? []
    const byId = options.find((opt) => opt.id === trimmed)
    if (byId) return byId.id
    const target = fold(trimmed)
    const byLabel = options.find((opt) => fold(opt.label) === target)
    return byLabel ? byLabel.id : null
  }
  return trimmed
}

function labelForValue(field: Field, value: unknown): string {
  if (value === undefined || value === null) return ''
  if (field.type === 'choice') {
    return field.options?.find((opt) => opt.id === value)?.label ?? String(value)
  }
  return String(value).trim()
}

export interface ClosedFieldNote {
  field: string
  why: string
  holder?: BarcodeHolder
}

export interface MixedEditResult {
  updated: string[]
  closed: ClosedFieldNote[]
  conflicts: ClosedFieldNote[]
  nowRow: Row
  changed: boolean
}

export function applyMixedProductEdit(params: {
  box: Box
  me: Person
  thing: Thing
  fields: Record<string, unknown>
  limits: ReturnType<typeof limitsOf>
  isDeputy: boolean
  isContentStaff?: boolean
  now: number
  lang: Lang
  barcodeIndex?: Map<string, Row>
}): MixedEditResult {
  const { box, me, thing, fields, limits, isDeputy, isContentStaff = false, now, lang, barcodeIndex } = params
  const mayIdentity = isDeputy || isContentStaff
  const { table, row } = thing
  const nextValues: Record<string, unknown> = { ...row.values }
  const updated: string[] = []
  const closed: ClosedFieldNote[] = []
  const conflicts: ClosedFieldNote[] = []
  const blockedSpecIds = blockedFieldIds(table)
  const keys = Object.keys(fields)
  const deny = (field: string, why: string, holder?: BarcodeHolder) => {
    const note: ClosedFieldNote = holder ? { field, why, holder } : { field, why }
    closed.push(note)
    if (holder) conflicts.push(note)
  }

  // First handle group + category together so paired validation works atomically in mixed edits.
  const wantsGroup = Object.hasOwn(fields, 'group')
  const wantsCategory = Object.hasOwn(fields, 'category')
  const groupField = table.sell?.group ? table.fields.find((f) => f.id === table.sell!.group) : undefined
  const kindId = table.sell?.specs?.kind
  const kindField = kindId ? table.fields.find((f) => f.id === kindId) : undefined
  const kindGroups = table.sell?.specs?.kindGroups

  if (wantsGroup || wantsCategory) {
    if (!mayIdentity) {
      if (wantsGroup) deny('group', pick(lang, 'Group can only be edited by product, marketing or deputy AI.', 'Chỉ AI của sản phẩm, marketing hoặc phó giám đốc mới được sửa nhóm hàng.'))
      if (wantsCategory) deny('category', pick(lang, 'Detailed category can only be edited by product, marketing or deputy AI.', 'Chỉ AI của sản phẩm, marketing hoặc phó giám đốc mới được sửa danh mục chi tiết.'))
    } else {
      let resolvedGroup: string | null = null
      let resolvedCategory: string | null = null
      let groupOk = wantsGroup
      let categoryOk = wantsCategory

      if (wantsGroup) {
        if (!groupField || !seesCell(box, limits, table.id, groupField.id, row)) {
          deny('group', pick(lang, 'This product table has no editable group field.', 'Bảng sản phẩm chưa có ô nhóm hàng sửa được.'))
          groupOk = false
        } else {
          resolvedGroup = resolveFieldValue(groupField, fields.group)
          if (!resolvedGroup) {
            deny('group', pick(lang, 'Invalid group value.', 'Giá trị nhóm hàng không hợp lệ.'))
            groupOk = false
          }
        }
      }

      if (wantsCategory) {
        if (!kindField || !seesCell(box, limits, table.id, kindField.id, row)) {
          deny('category', pick(lang, 'This product table has no editable detailed category field.', 'Bảng sản phẩm chưa có ô danh mục chi tiết sửa được.'))
          categoryOk = false
        } else {
          resolvedCategory = resolveFieldValue(kindField, fields.category)
          if (!resolvedCategory) {
            deny('category', pick(lang, 'Invalid detailed category value.', 'Giá trị danh mục chi tiết không hợp lệ.'))
            categoryOk = false
          }
        }
      }

      // Check kind -> group pairing rule when specs.kindGroups is configured.
      if (kindGroups && (groupOk || categoryOk)) {
        const effectiveGroup = groupOk && groupField ? resolvedGroup! : (groupField ? String(row.values[groupField.id] ?? '') : '')
        const effectiveGroupLabel = groupOk && groupField ? labelForValue(groupField, resolvedGroup) : (groupField ? labelForValue(groupField, row.values[groupField.id]) : '')
        const effectiveCategory = categoryOk && kindField ? resolvedCategory! : (kindField ? String(row.values[kindField.id] ?? '') : '')
        const effectiveCategoryLabel = categoryOk && kindField ? labelForValue(kindField, resolvedCategory) : (kindField ? labelForValue(kindField, row.values[kindField.id]) : '')
        const mappedGroup = (effectiveCategory && Object.hasOwn(kindGroups, effectiveCategory))
          ? kindGroups[effectiveCategory]
          : (effectiveCategoryLabel && Object.hasOwn(kindGroups, effectiveCategoryLabel))
            ? kindGroups[effectiveCategoryLabel]
            : undefined
        const fits = !mappedGroup || mappedGroup === effectiveGroup || mappedGroup === effectiveGroupLabel || fold(mappedGroup) === fold(effectiveGroupLabel)
        if (!fits) {
          if (groupOk && !categoryOk) {
            deny('group', pick(lang, `Current detailed category belongs to "${mappedGroup}". Send a matching category too.`, `Danh mục chi tiết hiện tại thuộc nhóm "${mappedGroup}". Hãy gửi kèm danh mục chi tiết phù hợp.`))
            groupOk = false
          } else if (categoryOk && !groupOk) {
            deny('category', pick(lang, `Detailed category "${effectiveCategoryLabel || effectiveCategory}" belongs to group "${mappedGroup}", not "${effectiveGroupLabel || effectiveGroup}".`, `Danh mục chi tiết "${effectiveCategoryLabel || effectiveCategory}" thuộc nhóm "${mappedGroup}", không thuộc "${effectiveGroupLabel || effectiveGroup}".`))
            categoryOk = false
          } else {
            const msg = pick(lang, `Detailed category "${effectiveCategoryLabel || effectiveCategory}" belongs to group "${mappedGroup}", not "${effectiveGroupLabel || effectiveGroup}".`, `Danh mục chi tiết "${effectiveCategoryLabel || effectiveCategory}" thuộc nhóm "${mappedGroup}", không thuộc "${effectiveGroupLabel || effectiveGroup}".`)
            deny('group', msg)
            deny('category', msg)
            groupOk = false
            categoryOk = false
          }
        }
      }

      if (groupOk && groupField && resolvedGroup !== null) {
        nextValues[groupField.id] = resolvedGroup
        updated.push('group')
      }
      if (categoryOk && kindField && resolvedCategory !== null) {
        nextValues[kindField.id] = resolvedCategory
        updated.push('category')
      }
    }
  }

  for (const key of keys) {
    if (key === 'group' || key === 'category') continue

    if (key === 'name') {
      if (!mayIdentity) {
        deny('name', pick(lang, 'Product name can only be edited by product, marketing or deputy AI.', 'Chỉ AI của sản phẩm, marketing hoặc phó giám đốc mới được sửa tên sản phẩm.'))
        continue
      }
      const nameField = table.fields[0]
      if (!nameField || !seesCell(box, limits, table.id, nameField.id, row)) {
        deny('name', pick(lang, 'Name field is not editable.', 'Không sửa được ô tên sản phẩm.'))
        continue
      }
      const nextName = typeof fields.name === 'string' ? fields.name.trim() : ''
      if (!nextName) {
        deny('name', pick(lang, 'Product name cannot be empty.', 'Tên sản phẩm không được để trống.'))
        continue
      }
      nextValues[nameField.id] = nextName
      updated.push('name')
      continue
    }

    if (key === 'barcode') {
      if (!mayIdentity) {
        deny('barcode', pick(lang, 'Barcode can only be edited by product, marketing or deputy AI.', 'Chỉ AI của sản phẩm, marketing hoặc phó giám đốc mới được sửa mã vạch.'))
        continue
      }
      const barcodeField = findBarcodeField(table)
      if (!barcodeField || !seesCell(box, limits, table.id, barcodeField.id, row)) {
        deny('barcode', pick(lang, 'This product table has no editable barcode field.', 'Bảng sản phẩm chưa có ô mã vạch sửa được.'))
        continue
      }
      const rawBar = typeof fields.barcode === 'string' || typeof fields.barcode === 'number' ? String(fields.barcode).trim() : ''
      if (!rawBar) {
        deny('barcode', pick(lang, 'Barcode cannot be empty.', 'Mã vạch không được để trống.'))
        continue
      }
      const holder = findBarcodeHolder(box, table, barcodeField, thing.id, rawBar, barcodeIndex)
      if (holder) {
        deny('barcode', pick(
          lang,
          `Barcode "${rawBar}" is already on ${holder.name} (${holder.code}).`,
          `Mã vạch "${rawBar}" đã nằm trên ${holder.name} (${holder.code}).`,
        ), holder)
        continue
      }
      nextValues[barcodeField.id] = barcodeField.type === 'number' && Number.isFinite(Number(rawBar)) ? Number(rawBar) : rawBar
      updated.push('barcode')
      continue
    }

    if (key === 'brandCode' || key === 'mpn') {
      if (!mayIdentity) {
        deny(key, pick(lang, 'Manufacturer code can only be edited by product, marketing or deputy AI.', 'Chỉ AI của sản phẩm, marketing hoặc phó giám đốc mới được sửa mã hãng sản xuất.'))
        continue
      }
      const mpnField = findMpnField(table)
      if (!mpnField || !seesCell(box, limits, table.id, mpnField.id, row)) {
        deny(key, pick(lang, 'This product table has no editable manufacturer code field.', 'Bảng sản phẩm chưa có ô mã hãng sản xuất sửa được.'))
        continue
      }
      const rawMpn = typeof fields[key] === 'string' ? fields[key].trim() : ''
      if (!rawMpn) {
        deny(key, pick(lang, 'Manufacturer code cannot be empty.', 'Mã hãng sản xuất không được để trống.'))
        continue
      }
      const holder = findBarcodeHolder(box, table, mpnField, thing.id, rawMpn)
      if (holder) {
        deny(key, pick(
          lang,
          `Manufacturer code "${rawMpn}" is already on ${holder.name} (${holder.code}).`,
          `Mã hãng sản xuất "${rawMpn}" đã nằm trên ${holder.name} (${holder.code}).`,
        ), holder)
        continue
      }
      nextValues[mpnField.id] = rawMpn
      updated.push(key)
      continue
    }

    if (key === 'model') {
      if (!mayIdentity) {
        deny('model', pick(lang, 'Model can only be edited by product, marketing or deputy AI.', 'Chỉ AI của sản phẩm, marketing hoặc phó giám đốc mới được sửa model.'))
        continue
      }
      const modelField = findModelField(table)
      if (!modelField || !seesCell(box, limits, table.id, modelField.id, row)) {
        deny('model', pick(lang, 'This product table has no editable model field.', 'Bảng sản phẩm chưa có ô model sửa được.'))
        continue
      }
      const rawModel = typeof fields.model === 'string' ? fields.model.trim() : ''
      if (!rawModel) {
        deny('model', pick(lang, 'Model cannot be empty.', 'Model không được để trống.'))
        continue
      }
      const holder = findBarcodeHolder(box, table, modelField, thing.id, rawModel)
      if (holder) {
        deny('model', pick(
          lang,
          `Model "${rawModel}" is already on ${holder.name} (${holder.code}).`,
          `Model "${rawModel}" đã nằm trên ${holder.name} (${holder.code}).`,
        ), holder)
        continue
      }
      nextValues[modelField.id] = rawModel
      updated.push('model')
      continue
    }

    if (key === 'family') {
      if (!mayIdentity) {
        deny('family', pick(lang, 'Variant group can only be edited by product, marketing or deputy AI.', 'Chỉ AI của sản phẩm, marketing hoặc phó giám đốc mới được sửa nhóm biến thể.'))
        continue
      }
      const familyField = table.sell?.family ? table.fields.find((f) => f.id === table.sell!.family && !blockedSpecIds.has(f.id)) : undefined
      if (!familyField || !seesCell(box, limits, table.id, familyField.id, row)) {
        deny('family', pick(lang, 'This product table has no editable variant group field.', 'Bảng sản phẩm chưa có ô nhóm biến thể sửa được.'))
        continue
      }
      const rawFamily = typeof fields.family === 'string' ? fields.family.trim() : ''
      if (!rawFamily) {
        deny('family', pick(lang, 'Variant group cannot be empty.', 'Nhóm biến thể không được để trống.'))
        continue
      }
      nextValues[familyField.id] = rawFamily
      updated.push('family')
      continue
    }

    if (key === 'variants') {
      if (!mayIdentity) {
        deny('variants', pick(lang, 'Variant attributes can only be edited by product, marketing or deputy AI.', 'Chỉ AI của sản phẩm, marketing hoặc phó giám đốc mới được sửa thuộc tính biến thể.'))
        continue
      }
      const variantsObj = fields.variants && typeof fields.variants === 'object' && !Array.isArray(fields.variants) ? fields.variants as Record<string, unknown> : {}
      const optionIds = new Set(table.sell?.options ?? [])
      for (const [optName, optValue] of Object.entries(variantsObj)) {
        const field = table.fields.find((f) => optionIds.has(f.id) && !blockedSpecIds.has(f.id) && (f.id === optName || fold(f.name) === fold(optName)))
        const resolved = field ? resolveFieldValue(field, optValue) : null
        if (field && seesCell(box, limits, table.id, field.id, row) && resolved !== null) {
          nextValues[field.id] = resolved
          updated.push(`variants.${optName}`)
        } else {
          deny(`variants.${optName}`, pick(lang, `Variant attribute "${optName}" is not editable.`, `Thuộc tính biến thể "${optName}" không sửa được.`))
        }
      }
      continue
    }

    if (!DEPUTY_CONTENT_FIELDS.has(key)) {
      const k = foldKey(key)
      if (k === 'sku' || k === 'code' || k === 'ma' || k === 'ma hang' || k === 'ma san pham' || k === 'ma sp') {
        deny(key, pick(lang, 'SKU never changes.', 'Không bao giờ được đổi SKU.'))
      } else if (CLOSED_KEY_NAMES.has(k)) {
        deny(key, pick(lang, `Field "${key}" is closed to AI.`, `Trường "${key}" không được sửa qua AI.`))
      } else {
        deny(key, pick(lang, `Field "${key}" cannot be edited through AI.`, `Không được sửa trường "${key}" qua AI.`))
      }
      continue
    }

    if (key === 'specs') {
      const specsObj = fields.specs && typeof fields.specs === 'object' && !Array.isArray(fields.specs) ? fields.specs as Record<string, unknown> : {}
      const factIds = new Set(table.sell?.facts ?? [])
      for (const [specName, specValue] of Object.entries(specsObj)) {
        const field = table.fields.find((f) => factIds.has(f.id) && !blockedSpecIds.has(f.id) && fold(f.name) === fold(specName))
        if (field && seesCell(box, limits, table.id, field.id, row) && typeof specValue === 'string') {
          nextValues[field.id] = specValue
          updated.push(`specs.${specName}`)
        } else {
          deny(`specs.${specName}`, pick(lang, `Spec "${specName}" is not editable.`, `Thông số "${specName}" không sửa được.`))
        }
      }
      continue
    }

    const target = mapContentField(table, key)
    if (!target || !seesCell(box, limits, table.id, target.id, row)) {
      deny(key, pick(lang, `No editable "${key}" field exists on this product.`, `Sản phẩm không có trường "${key}" sửa được.`))
      continue
    }
    if (key === 'photos') {
      if (!Array.isArray(fields.photos) || !fields.photos.every((one) => typeof one === 'string' && isValidDeputyPhotoUrl(one))) {
        deny('photos', pick(lang, 'photos must be https URLs or shop paths starting with /.', 'photos chỉ được là đường dẫn https hoặc đường dẫn nội bộ bắt đầu bằng /.'))
        continue
      }
      nextValues[target.id] = fields.photos.map((one) => one.trim())
      updated.push('photos')
    } else if (typeof fields[key] === 'string') {
      nextValues[target.id] = fields[key]
      updated.push(key)
    } else {
      deny(key, pick(lang, `Invalid value for "${key}".`, `Giá trị "${key}" không hợp lệ.`))
    }
  }

  const nowRow: Row = { ...row, values: nextValues, at: now, by: me.id }
  return { updated, closed, conflicts, nowRow, changed: updated.length > 0 }
}

export interface SetAsideItem {
  seller: string
  code: string
  reason: string
  why: string
  href: string
  for: 'deputy'
}

export const deputyGoodsLink = (rowId?: string): string => (rowId ? `#/goods/${rowId}` : '#/supply')

export function setAsideEntry(seller: string, code: string, reason: string, why: string, rowId?: string): SetAsideItem {
  return { seller, code, reason, why, href: deputyGoodsLink(rowId), for: 'deputy' }
}

export function stopReasonVi(stop: string | undefined, lang: Lang): string {
  switch (stop) {
    case 'twice': return pick(lang, 'Duplicate colour in the supplier list.', 'Trùng màu trong bảng giá nhà cung cấp.')
    case 'colour': return pick(lang, 'This colour already exists on our product.', 'Màu này đã có trên sản phẩm hiện tại.')
    case 'which': return pick(lang, 'Missing colour to tell variants apart.', 'Thiếu màu để phân biệt các biến thể.')
    case 'name': return pick(lang, 'Supplier line has no product name.', 'Dòng nhà cung cấp chưa có tên sản phẩm.')
    case 'many': return pick(lang, 'Too many variants for one product.', 'Quá nhiều biến thể cho một sản phẩm.')
    case 'several': return pick(lang, 'This line lists several colours. The owner or a deputy has to say on the supplier page whether they are products of their own.', 'Dòng này ghi nhiều màu. Chủ hoặc phó cần chọn ở trang Nhà cung cấp có tách thành từng mã không.')
    case 'table': return pick(lang, 'No matching product table found.', 'Chưa xác định được bảng sản phẩm phù hợp.')
    default: return pick(lang, 'Line cannot be added automatically.', 'Dòng này chưa thể tạo tự động.')
  }
}
