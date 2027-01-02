// origin: siso build. Staff personal AI tools served at `/mcp` when `house.ownAi.on` is true.
// Pure against Box: zero UI, zero partner names, explicit allowlisted output fields only.
// No cost, buying price, supplier retail, margin, order money, debt, customer, invoice, expense or supplier contact ever leaves here.
import { minorDigits } from '@siso-blocks/bos'
import type { App, OwnAiRules } from './mcp.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Lang } from '../base/kind.ts'
import { same, stands } from '../base/merge.ts'
import { newId, type Change, type Deed, type Field, type Kind, type Pair, type PairStep, type Person, type Row, type Table } from '../base/model.ts'
import { codeOf, lastCost } from '../buying/api.ts'
import { textIn, thingsOf, type ArticleState, type DataIssue, type SellingNote, type Thing } from '../goods/door.ts'
import { knowsNoSuppliers, limitsOf, seesCell } from '../roles/api.ts'
import { codeOfTheirs, hasIt, hasVariantMismatch, offered, ourName, pairId, planMake, pointsFor, provenBy, runMake, sayOf, standsAt, take, workOf, type Their } from '../supply/door.ts'
import { FENCE, theirs } from '../base/theirs.ts'
import {
  DEPUTY_AI_UNDO_MS,
  OWN_AI_CONTENT_DIRECT,
  OWN_AI_MARKETING_TOOLS,
  OWN_AI_SUPPLIER_TOOLS,
  OWN_AI_UNDO_MS,
  PRICE_LOCK_MS,
  appAllowsOwnAiTool,
  closedMessage,
  deputyDirectOn,
  isClosedOwnAiTool,
  isOwnAiDeputy,
  isOwnAiMarketingOnly,
  mayContentToolDirect,
  priceAskMessage,
  unavailableMessage,
} from './own-ai-policy.ts'
import {
  applyMixedProductEdit,
  deputyGoodsLink,
  setAsideEntry,
  stopReasonVi,
  type SetAsideItem,
} from './deputy-ops.ts'
import { trial, type Sight } from './trial.ts'

const NEW = '2026-07-28'
const OLD = ['2025-11-25', '2025-06-18', '2025-03-26']
const KEY = 'io.modelcontextprotocol'
const MOST_PAGE = 50
const DEFAULT_PAGE = 20

const REFUSE_TAGS: Record<string, PairStep['why'] extends (infer T)[] | undefined ? T : never> = {
  colour: 'colour', color: 'colour', khac_mau: 'colour',
  size: 'size', khac_size: 'size',
  kind: 'kind', khac_loai: 'kind',
  model: 'model', khac_model: 'model',
  brand: 'brand', khac_hang: 'brand',
}
const ISSUE_KINDS = new Set(['wrong_info', 'missing_photo', 'missing_spec', 'duplicate', 'wrong_match', 'other'])
const TOLD_NOT_IN_DEED = new Set<Kind>(['deed', 'past', 'notice', 'ran', 'job', 'house', 'person', 'snag'])
const PHONE_RE = /(?:\+?84|0)(?:[\s.-]?\d){8,10}\b/g
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const SUBMIT_KINDS: Record<string, 'script' | 'article' | 'video_idea' | 'caption'> = {
  script: 'script', kich_ban: 'script',
  article: 'article', bai_viet: 'article',
  video_idea: 'video_idea', y_tuong_video: 'video_idea',
  caption: 'caption',
}
const NOTE_LABELS: Record<SellingNote['kind'], string> = {
  key_ban: 'Key bán hàng',
  cau_hoi: 'Câu khách hay hỏi',
  kinh_nghiem: 'Kinh nghiệm xử lý đơn',
  usp: 'Điểm bán nổi bật (USP)',
  cong_thuc: 'Công thức nội dung',
}
const MAX_SUBMIT_PER_DAY = 20

interface ToolDef {
  name: string
  title: string
  description: string
  writes: boolean
  inputSchema: Record<string, unknown>
}

export const OWN_AI_TOOL_DEFS: readonly ToolDef[] = [
  {
    name: 'supplier_lines.unmatched_in_stock',
    title: 'Unmatched supplier lines in stock',
    description: 'List supplier lines currently in stock with no match to our products. No buying price or supplier contact is returned.',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        seller: { type: 'string', description: 'Optional supplier row id.' },
        query: { type: 'string', description: 'Optional search text.' },
        page: { type: 'integer', minimum: 1 },
        limit: { type: 'integer', minimum: 1, maximum: MOST_PAGE },
      },
    },
  },
  {
    name: 'supplier_match.queue',
    title: 'Supplier match queue',
    description: 'List supplier lines waiting for match review or unmatched.',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        view: { type: 'string', enum: ['waiting', 'unmatched'] },
        seller: { type: 'string' },
        page: { type: 'integer', minimum: 1 },
        limit: { type: 'integer', minimum: 1, maximum: MOST_PAGE },
      },
    },
  },
  {
    name: 'supplier_match.compare',
    title: 'Compare supplier line and product',
    description: 'Compare a supplier line against a product criterion by criterion (match, mismatch, missing).',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['seller', 'code'],
      properties: {
        seller: { type: 'string' },
        code: { type: 'string' },
        sku: { type: 'string', description: 'Optional product id or code; defaults to the suggested or held product.' },
      },
    },
  },
  {
    name: 'product.search',
    title: 'Search products',
    description: 'Search active products by text, code, brand or group. Returns safe catalogue fields only.',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        query: { type: 'string' },
        page: { type: 'integer', minimum: 1 },
        limit: { type: 'integer', minimum: 1, maximum: MOST_PAGE },
      },
    },
  },
  {
    name: 'product.facts',
    title: 'Product facts',
    description: 'Read safe catalogue facts for one product (no cost, buying price, margin, or supplier).',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['sku'],
      properties: { sku: { type: 'string' } },
    },
  },
  {
    name: 'product.profile',
    title: 'Product public profile',
    description: 'Read one product public profile for content work: specs, description, photos (phone numbers and emails masked; no cost, margin, or supplier).',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: { sku: { type: 'string' }, san_pham: { type: 'string' } },
    },
  },
  {
    name: 'price.sku',
    title: 'Product selling price',
    description: 'Read selling price only for one product and optional sales channel. Never returns cost, buying price, supplier retail, floor, or margin.',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['sku'],
      properties: { sku: { type: 'string' }, channel: { type: 'string' }, tier: { type: 'string' } },
    },
  },
  {
    name: 'stock.find',
    title: 'Find sellable stock',
    description: 'Check sellable quantity by name, SKU or barcode (no cost, no supplier name or contact).',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: { search: { type: 'string' }, query: { type: 'string' } },
    },
  },
  {
    name: 'stock.sku',
    title: 'Stock by SKU',
    description: 'Read on-hand, held, available quantity and whether a matched supplier has stock (no cost, no supplier name or contact).',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['sku'],
      properties: { sku: { type: 'string' } },
    },
  },
  {
    name: 'stock.alternatives',
    title: 'Sellable alternatives',
    description: 'Up to 3 sellable products in the same group and selling price band (no cost, no supplier name or contact).',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['sku'],
      properties: { sku: { type: 'string' } },
    },
  },
  {
    name: 'know.selling_notes',
    title: 'Selling notes',
    description: 'Read safe selling notes by SKU or keyword (no author name, no phone/email, no cost or supplier price).',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: { sku: { type: 'string' }, query: { type: 'string' }, tu_khoa: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 10 } },
    },
  },
  {
    name: 'content.submit',
    title: 'Submit content draft',
    description: 'Submit a script, article, video idea or caption for review (no publishing, no phone/email, max 20/day).',
    writes: true,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        sku: { type: 'string' }, san_pham: { type: 'string' },
        kind: { type: 'string', enum: Object.keys(SUBMIT_KINDS) },
        loai: { type: 'string', enum: Object.keys(SUBMIT_KINDS) },
        title: { type: 'string', minLength: 1, maxLength: 200 },
        tieu_de: { type: 'string', minLength: 1, maxLength: 200 },
        body: { type: 'string', minLength: 1, maxLength: 20000 },
        noi_dung: { type: 'string', minLength: 1, maxLength: 20000 },
        channel: { type: 'string' }, kenh: { type: 'string' },
        skill: { type: 'object', additionalProperties: false, properties: { code: { type: 'string' }, ma: { type: 'string' }, version: { type: 'integer', minimum: 1 }, so: { type: 'integer', minimum: 1 } } },
      },
    },
  },
  {
    name: 'content.history',
    title: 'Content history for a product',
    description: 'Read recent content submissions, edits, article status and selling notes for one product (newest first, capped, fenced, contacts masked, no cost/supplier/author, never labelled published).',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        sku: { type: 'string' },
        san_pham: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 30 },
      },
    },
  },
  {
    name: 'workflow.get',
    title: 'Content working order',
    description: 'Return the fixed step-by-step working order for a content job kind (script, video idea, article, caption), noting which tools exist now and where human approval is required.',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        kind: { type: 'string', enum: ['kich_ban', 'y_tuong_video', 'bai_viet', 'caption'] },
        loai: { type: 'string', enum: ['kich_ban', 'y_tuong_video', 'bai_viet', 'caption'] },
      },
    },
  },
  {
    name: 'content.article_queue',
    title: 'Products missing an article',
    description: 'List active products missing a web article, with your own in-progress items first.',
    writes: false,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        brand: { type: 'string' },
        availableOnly: { type: 'boolean' },
        page: { type: 'integer', minimum: 1 },
        limit: { type: 'integer', minimum: 1, maximum: MOST_PAGE },
      },
    },
  },
  {
    name: 'supplier_match.propose',
    title: 'Propose supplier match',
    description: 'Match a supplier code to an existing product. Deputy executes directly (undoable 7 days); others create a request.',
    writes: true,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['seller', 'code', 'sku'],
      properties: {
        seller: { type: 'string' },
        code: { type: 'string' },
        sku: { type: 'string' },
        reason: { type: 'string' },
        once: { type: 'string' },
      },
    },
  },
  {
    name: 'supplier_match.approve',
    title: 'Approve certain supplier match',
    description: 'Approve certain (barcode/model/code) supplier matches not proposed by yourself. Deputy executes directly (undoable 7 days).',
    writes: true,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        seller: { type: 'string' },
        code: { type: 'string' },
        sku: { type: 'string' },
        items: {
          type: 'array', minItems: 1, maxItems: 500,
          items: {
            type: 'object', additionalProperties: false, required: ['seller', 'code'],
            properties: { seller: { type: 'string' }, code: { type: 'string' }, sku: { type: 'string' } },
          },
        },
        once: { type: 'string' },
      },
    },
  },
  {
    name: 'supplier_match.refuse',
    title: 'Refuse supplier match',
    description: 'Refuse a wrong supplier code match with a reason (5 to 300 chars). Deputy executes directly (undoable 7 days).',
    writes: true,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['seller', 'code', 'sku', 'reason'],
      properties: {
        seller: { type: 'string' },
        code: { type: 'string' },
        sku: { type: 'string' },
        reason: { type: 'string', minLength: 5, maxLength: 300 },
        tags: { type: 'array', items: { type: 'string' } },
        once: { type: 'string' },
      },
    },
  },
  {
    name: 'product.create_proposal',
    title: 'Create product from supplier line',
    description: 'Create new products from unmatched in-stock supplier lines (no selling price set). Deputy executes directly (undoable 7 days); doubtful/duplicate lines are set aside alone for the deputy.',
    writes: true,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['items'],
      properties: {
        batchName: { type: 'string' },
        items: {
          type: 'array', minItems: 1, maxItems: 500,
          items: {
            type: 'object', additionalProperties: false, required: ['seller', 'code'],
            properties: {
              seller: { type: 'string' },
              code: { type: 'string' },
              reason: { type: 'string', minLength: 5, maxLength: 300 },
            },
          },
        },
        once: { type: 'string' },
      },
    },
  },
  {
    name: 'product.edit',
    title: 'Edit product fields',
    description: 'Product, marketing, and deputy AI: edits description, specs, highlights, photos, seoTitle, seoDescription, name, group, category (paired with group), barcode, brandCode/mpn, model (unique), family, and variants on existing products. Mixed edits apply open fields and name closed ones. Never changes SKU, brand, unit, conversion, supplier, price, cost, or stock.',
    writes: true,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['sku', 'fields'],
      properties: {
        sku: { type: 'string' },
        fields: {
          type: 'object', additionalProperties: true,
          properties: {
            name: { type: 'string' },
            group: { type: 'string' },
            category: { type: 'string' },
            barcode: { type: 'string' },
            brandCode: { type: 'string' },
            mpn: { type: 'string' },
            model: { type: 'string' },
            family: { type: 'string' },
            variants: { type: 'object' },
            description: { type: 'string' },
            specs: { type: 'object' },
            highlights: { type: 'string' },
            photos: { type: 'array', items: { type: 'string' } },
            seoTitle: { type: 'string' },
            seoDescription: { type: 'string' },
          },
        },
        once: { type: 'string' },
      },
    },
  },
  {
    name: 'product.flag_issue',
    title: 'Flag product data issue',
    description: 'Flag a data problem on a product without modifying prices or stock. Undoable for 24 h.',
    writes: true,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['sku', 'kind', 'note'],
      properties: {
        sku: { type: 'string' },
        kind: { type: 'string', enum: [...ISSUE_KINDS] },
        note: { type: 'string', minLength: 3, maxLength: 300 },
        once: { type: 'string' },
      },
    },
  },
  {
    name: 'content.article_done',
    title: 'Mark web article status',
    description: 'Mark one or many products (up to cap) as writing or done with shop article links in one call. Undoable for 24 h.',
    writes: true,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        sku: { type: 'string' },
        status: { type: 'string', enum: ['writing', 'done', 'dang_viet', 'da_dang'] },
        link: { type: 'string' },
        day: { type: 'string' },
        items: {
          type: 'array', minItems: 1, maxItems: 500,
          items: {
            type: 'object', additionalProperties: false, required: ['sku', 'status'],
            properties: {
              sku: { type: 'string' },
              status: { type: 'string', enum: ['writing', 'done', 'dang_viet', 'da_dang'] },
              link: { type: 'string' },
              day: { type: 'string' },
            },
          },
        },
        once: { type: 'string' },
      },
    },
  },
  {
    name: 'price.change',
    title: 'Change selling price',
    description: 'Propose or apply a selling price change. Deputy applies directly only inside the allowed band and above cost/lowest supplier price; server never returns cost, margin, floor, or band numbers.',
    writes: true,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['sku', 'price'],
      properties: {
        sku: { type: 'string' },
        price: { type: 'number', exclusiveMinimum: 0 },
        reason: { type: 'string', maxLength: 300 },
        once: { type: 'string' },
      },
    },
  },
  {
    name: 'undo',
    title: 'Undo own AI action',
    description: 'Undo one deed performed by this same person and app (7 days for deputy AI, 24 h otherwise), while untouched.',
    writes: true,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['deed'],
      properties: {
        deed: { type: 'string' },
      },
    },
  },
]

const DEF_BY_NAME = new Map(OWN_AI_TOOL_DEFS.map((one) => [one.name, one]))

class OwnAiStop extends Error {
  constructor(message: string) { super(message) }
}

const langOf = (box: Box): Lang => box.one('house', 'house')?.lang ?? 'en'
const pick = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)
const clampPage = (value: unknown) => Math.max(1, Number.isInteger(value) ? Number(value) : 1)
const clampLimit = (value: unknown) => Math.min(MOST_PAGE, Math.max(1, Number.isInteger(value) ? Number(value) : DEFAULT_PAGE))
const paginate = <T>(all: readonly T[], page: number, limit: number) => ({
  items: all.slice((page - 1) * limit, page * limit),
  page,
  limit,
  count: all.length,
  hasMore: page * limit < all.length,
})
const normCode = (value: string) => value.trim().toUpperCase()
const obj = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {})
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const asJson = (data: Record<string, unknown>) => JSON.stringify(data)
const todayDay = () => new Date().toISOString().slice(0, 10)
const maskContacts = (text: string): string => text.replace(PHONE_RE, '(ẩn SĐT)').replace(EMAIL_RE, '(ẩn email)')
const hasContact = (text: string): boolean => new RegExp(PHONE_RE.source, 'g').test(text) || new RegExp(EMAIL_RE.source, 'gi').test(text)
const cleanText = (raw: string): string => raw.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim()
const fenceText = (raw: string): string => theirs(cleanText(raw))
const SAFE_SPEC_TYPES = new Set<Field['type']>(['text', 'long', 'choice', 'check', 'date', 'number'])
const SENSITIVE_SPEC_NAME = /(?:gia_?von|cost|margin|bien_?loi|loi_?nhuan|gia_?san|floor|cong_?no|debt|luong|salary|bank|tai_?khoan|thue|tax)/
const safeArticleOf = (article: ArticleState | undefined) =>
  article ? { state: article.state, ...(article.link ? { link: cleanText(article.link) } : {}), ...(article.day ? { day: article.day } : {}) } : undefined

function safeSpecsOf(box: Box, limits: ReturnType<typeof limitsOf>, thing: Thing, mask = false): Record<string, string> {
  const blockedIds = new Set([
    thing.table.stock?.cost,
    thing.table.stock?.field,
    thing.table.sell?.price,
    thing.table.sell?.was,
    ...(thing.table.sell?.channels ?? []).map((one) => one.field),
  ].filter((id): id is string => !!id))
  const specs: Record<string, string> = {}
  for (const id of thing.table.sell?.facts ?? []) {
    if (blockedIds.has(id)) continue
    const field = thing.table.fields.find((one) => one.id === id)
    if (!field || !SAFE_SPEC_TYPES.has(field.type)) continue
    if (SENSITIVE_SPEC_NAME.test(fold(field.name).replace(/\s+/g, '_'))) continue
    if (!seesCell(box, limits, thing.table.id, id, thing.row)) continue
    const val = textIn(thing.table, thing.row, id)
    if (val) specs[cleanText(field.name)] = fenceText(mask ? maskContacts(val) : val)
  }
  return specs
}

function isValidPhotoUrl(raw: string): boolean {
  const url = raw.trim()
  if (!url || url.length > 500 || /[\s\\<>"']/.test(url)) return false
  if (url.startsWith('/')) return !url.startsWith('//')
  if (!URL.canParse(url)) return false
  const parsed = new URL(url)
  return parsed.protocol === 'https:' && !parsed.username && !parsed.password
}

function matchedInStockRows(box: Box, now: number): Set<string> {
  const out = new Set<string>()
  for (const one of workOf(box, now).theirs) {
    if (one.held && !one.gone && !one.old && !!hasIt(one.line)) out.add(one.held.row)
  }
  return out
}

function stockSnapshotOf(thing: Thing, matchedInStock: Set<string>) {
  const onHand = thing.level ?? 0
  const held = thing.item?.held ?? 0
  const available = onHand - held
  const hasSupplierStock = matchedInStock.has(thing.id)
  return { onHand, held, available, hasSupplierStock, sellable: available > 0 || hasSupplierStock }
}

function alternativesFor(box: Box, me: Person, target: Thing, all: Thing[], matchedInStock: Set<string>) {
  const limits = limitsOf(box, me)
  const targetPriceId = target.table.sell?.price
  const targetCanSeePrice = !!targetPriceId && seesCell(box, limits, target.table.id, targetPriceId, target.row)
  const basePrice = targetCanSeePrice ? target.price : undefined
  const groupFold = fold(target.group)
  const candidates = all
    .filter((one) => one.id !== target.id)
    .filter((one) => !groupFold || fold(one.group) === groupFold)
    .map((one) => {
      const snap = stockSnapshotOf(one, matchedInStock)
      const pId = one.table.sell?.price
      const canSee = !!pId && seesCell(box, limits, one.table.id, pId, one.row)
      const price = canSee ? one.price : undefined
      return { one, snap, price }
    })
    .filter(({ snap }) => snap.sellable)
    .filter(({ price }) => basePrice === undefined || price === undefined || (price >= basePrice * 0.6 && price <= basePrice * 1.4))
    .sort((a, z) => {
      if (basePrice !== undefined && a.price !== undefined && z.price !== undefined) {
        const diff = Math.abs(a.price - basePrice) - Math.abs(z.price - basePrice)
        if (diff !== 0) return diff
      }
      return z.snap.available - a.snap.available || a.one.name.localeCompare(z.one.name)
    })
    .slice(0, 3)
  return candidates.map(({ one, snap, price }) => ({
    id: one.id,
    code: cleanText(one.code || one.id),
    name: fenceText(one.name),
    group: cleanText(one.group),
    available: snap.available,
    hasSupplierStock: snap.hasSupplierStock,
    ...(price !== undefined ? { sellingPrice: price, currency: one.currency } : {}),
  }))
}

function findThing(box: Box, raw: string): Thing {
  const key = raw.trim().replace(/^row\//, '')
  const lang = langOf(box)
  if (!key) throw new OwnAiStop(pick(lang, 'Product code is required.', 'Cần mã sản phẩm.'))
  const all = thingsOf(box)
  const direct = all.find((one) => one.id === key)
  if (direct) return direct
  const upper = key.toUpperCase()
  const byCode = all.find((one) => one.code.toUpperCase() === upper || one.codes.some((c) => c.toUpperCase() === upper))
  if (byCode) return byCode
  throw new OwnAiStop(pick(lang, 'Product not found.', 'Không tìm thấy sản phẩm.'))
}

function findTheir(box: Box, seller: string, code: string, now: number): { work: ReturnType<typeof workOf>; their: Their } {
  const lang = langOf(box)
  const work = workOf(box, now)
  const sellerId = seller.trim().replace(/^row\//, '')
  const wanted = normCode(code)
  const their = work.theirs.find((one) => one.seller === sellerId && normCode(one.code) === wanted)
  if (!their) throw new OwnAiStop(pick(lang, 'Supplier line not found.', 'Không tìm thấy dòng nhà cung cấp.'))
  return { work, their }
}

function requireSupplierAccess(box: Box, me: Person): void {
  if (knowsNoSuppliers(box, me)) throw new OwnAiStop(closedMessage(langOf(box)))
}

function allowedHostsFor(box: Box, requestHost?: string): Set<string> {
  const hosts = new Set<string>()
  const add = (raw: unknown) => {
    if (typeof raw !== 'string' || !raw.trim()) return
    const text = raw.trim().toLowerCase()
    try {
      const parsed = new URL(text.includes('://') ? text : `https://${text}`)
      if (parsed.hostname) hosts.add(parsed.hostname.toLowerCase())
    } catch { /* ignore invalid host */ }
  }
  add(requestHost)
  for (const site of box.all('site') as unknown as Record<string, unknown>[]) {
    add(site.host)
    add(site.domain)
    add(site.url)
  }
  return hosts
}

function isValidArticleLink(raw: string, allowedHosts: Set<string>): boolean {
  const link = raw.trim()
  if (!link || link.length > 500 || /[\s\\<>]/.test(link)) return false
  if (link.startsWith('/')) return !link.startsWith('//')
  if (!URL.canParse(link)) return false
  const parsed = new URL(link)
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false
  const host = parsed.hostname.toLowerCase()
  for (const allowed of allowedHosts) {
    if (host === allowed) return true
    if (allowed !== 'localhost' && allowed !== '127.0.0.1' && host.endsWith(`.${allowed}`)) return true
  }
  return false
}

function mapEditField(table: Table, key: string): Field | undefined {
  const blocked = new Set([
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
    ...(table.sell?.channels ?? []).map((one) => one.field),
  ].filter((id): id is string => !!id))
  const byMatch = (pred: (f: Field, name: string) => boolean) => table.fields.find((f) => !blocked.has(f.id) && pred(f, fold(f.name)))
  if (key === 'description') return (table.sell?.words && !blocked.has(table.sell.words) ? table.fields.find((f) => f.id === table.sell!.words) : undefined) ?? byMatch((f, n) => (f.type === 'long' || f.type === 'text') && (n.includes('mo ta') || n.includes('description') || n.includes('words')))
  if (key === 'photos') return (table.sell?.picture && !blocked.has(table.sell.picture) ? table.fields.find((f) => f.id === table.sell!.picture) : undefined) ?? byMatch((f) => f.type === 'picture')
  if (key === 'highlights') return byMatch((f, n) => (f.type === 'long' || f.type === 'text') && (n.includes('noi bat') || n.includes('highlight')))
  if (key === 'seoTitle') return byMatch((f, n) => (f.type === 'text' || f.type === 'long') && (n.includes('seo title') || n.includes('tieu de seo')))
  if (key === 'seoDescription') return byMatch((f, n) => (f.type === 'text' || f.type === 'long') && (n.includes('seo desc') || n.includes('mo ta seo')))
  return undefined
}

function samePairOrOtherLean(box: Box, deed: Deed): boolean {
  const made = new Set(deed.changes.flatMap((one) => (!one.was && one.now && one.of === 'row' ? [one.item] : [])))
  if (!made.size) return false
  const ownPairs = new Set(deed.changes.flatMap((one) => (one.of === 'pair' ? [one.item] : [])))
  for (const kind of ['row', 'order', 'deal', 'buy', 'slip', 'pair', 'doc', 'bill', 'invoice', 'payment', 'shipment', 'returnRequest', 'remark', 'message', 'thread'] as Kind[]) {
    if (TOLD_NOT_IN_DEED.has(kind)) continue
    for (const one of box.all(kind)) {
      if (kind === 'row' && made.has(one.id)) continue
      if (kind === 'pair' && ownPairs.has(one.id)) continue
      const text = JSON.stringify(one)
      for (const id of made) {
        if (text.includes(`"${id}"`)) return true
      }
    }
  }
  return false
}

function checkOnce(box: Box, who: string, _app: App, once: string | undefined): Deed | undefined {
  if (!once) return undefined
  return box.all('deed').find((one) => one.by === who && one.once === once)
}

function recordDeed(
  box: Box,
  who: string,
  app: App,
  tool: string,
  state: 'done' | 'asks',
  told: string,
  changes: Change[],
  opts: { once?: string; to?: 'owner' } = {},
): Deed {
  const deed: Deed = {
    id: newId(),
    by: who,
    at: Date.now(),
    tool,
    state,
    changes,
    told,
    app: { id: app.id, name: app.name },
    ...(opts.to ? { to: opts.to } : {}),
    ...(opts.once ? { once: opts.once } : {}),
  }
  if (state === 'done') box.take(changes, (laid) => { deed.changes = laid; box.put('deed', deed) })
  else box.quietly(() => { box.put('deed', deed) })
  return deed
}

function safeSupplierLine(one: Their) {
  return {
    seller: cleanText(one.seller),
    sellerName: fenceText(one.who),
    code: cleanText(one.code),
    name: fenceText(one.line.name),
    ...(one.line.brand ? { brand: fenceText(one.line.brand) } : {}),
    ...(one.line.group ? { group: fenceText(one.line.group) } : {}),
    ...(one.line.colour ? { colour: fenceText(one.line.colour) } : {}),
    ...(one.line.size ? { size: fenceText(one.line.size) } : {}),
    ...(one.line.unit ? { unit: fenceText(one.line.unit) } : {}),
    ...(one.line.bars ? { barcode: cleanText(one.line.bars) } : {}),
    ...(one.line.model ? { model: cleanText(one.line.model) } : {}),
    hasStock: !one.old && !!hasIt(one.line),
    ...(one.line.left !== undefined ? { stockQty: one.line.left } : {}),
  }
}

function isCertainPair(one: Their): boolean {
  if (hasVariantMismatch(one.points)) return false
  if (provenBy(one)) return true
  if (!one.found) return false
  return one.found.how === 'barcode' || one.found.how === 'model' || one.found.how === 'code'
}

function runUndo(box: Box, who: string, me: Person, app: App, rules: OwnAiRules, given: Record<string, unknown>): Record<string, unknown> {
  const lang = langOf(box)
  const deedId = str(given.deed).replace(/^deed\//, '')
  if (!deedId) throw new OwnAiStop(pick(lang, 'Say which deed to undo.', 'Cần mã việc cần hoàn tác.'))
  const deed = box.all('deed').find((one) => one.id === deedId && one.by === who && one.app?.id === app.id)
  if (!deed || deed.state !== 'done' || deed.undoes) {
    throw new OwnAiStop(pick(lang, 'That action cannot be undone here.', 'Không thể hoàn tác việc này ở đây.'))
  }
  const now = Date.now()
  const isDeputy = isOwnAiDeputy(me, rules)
  const undoWindow = isDeputy ? DEPUTY_AI_UNDO_MS : OWN_AI_UNDO_MS
  if (now - deed.at > undoWindow) {
    throw new OwnAiStop(isDeputy
      ? pick(lang, 'The 7-day undo window has passed.', 'Đã quá thời hạn 7 ngày để hoàn tác.')
      : pick(lang, 'The 24-hour undo window has passed.', 'Đã quá thời hạn 24 giờ để hoàn tác.'))
  }
  const deputyOnlyUndoTools = new Set(['price.change', 'product.create_proposal', 'supplier_match.propose', 'supplier_match.approve', 'supplier_match.refuse'])
  if (deputyOnlyUndoTools.has(deed.tool) && !isDeputy) {
    throw new OwnAiStop(closedMessage(lang))
  }
  const pairChanges = deed.changes.filter((one) => one.of === 'pair')
  const rowChanges = deed.changes.filter((one) => one.of === 'row')
  if (deed.tool === 'product.create_proposal') {
    if (samePairOrOtherLean(box, deed)) {
      throw new OwnAiStop(pick(lang, 'Cannot undo: something else uses a created product.', 'Không hoàn tác được: đã có mục khác dùng sản phẩm mới tạo.'))
    }
    const undoPairs: Change[] = []
    for (const change of pairChanges) {
      const live = box.one('pair', change.item)
      const after = change.now as Pair | null
      const step = after?.steps.at(-1)
      if (!live || !step || live.steps.at(-1)?.id !== step.id || step.undoes) {
        throw new OwnAiStop(pick(lang, 'Cannot undo: this match changed since.', 'Không hoàn tác được: khớp mã đã thay đổi.'))
      }
      const undoStep: PairStep = { id: newId(), to: 'off', row: step.row, by: who, at: now, undoes: step.id }
      undoPairs.push({ id: newId(), of: 'pair', item: live.id, by: who, at: now, was: live, now: { ...live, steps: [...live.steps, undoStep], at: now } })
    }
    const undoRows: Change[] = []
    for (const change of rowChanges) {
      if (change.was) continue
      const live = box.one('row', change.item)
      if (!live || live.bin) continue
      undoRows.push({ id: newId(), of: 'row', item: live.id, by: who, at: now, was: live, now: { ...live, bin: now, at: now, by: who } })
    }
    if (!undoRows.length && !undoPairs.length) throw new OwnAiStop(pick(lang, 'Nothing left to undo.', 'Không còn gì để hoàn tác.'))
    box.take([...undoPairs, ...undoRows], () => {
      box.patch('deed', deed.id, { state: 'back', said: { by: who, at: now, app: app.id } })
    })
    return { ok: true, deedId: deed.id, tool: deed.tool, undone: true }
  }
  if (pairChanges.length && !rowChanges.length) {
    const undoPairs: Change[] = []
    for (const change of pairChanges) {
      const live = box.one('pair', change.item)
      const after = change.now as Pair | null
      const step = after?.steps.at(-1)
      if (!live || !step || live.steps.at(-1)?.id !== step.id || step.undoes) {
        throw new OwnAiStop(pick(lang, 'Cannot undo: this match changed since.', 'Không hoàn tác được: khớp mã đã thay đổi.'))
      }
      const undoStep: PairStep = { id: newId(), to: 'off', row: step.row, by: who, at: now, undoes: step.id }
      undoPairs.push({ id: newId(), of: 'pair', item: live.id, by: who, at: now, was: live, now: { ...live, steps: [...live.steps, undoStep], at: now } })
    }
    box.take(undoPairs, () => {
      box.patch('deed', deed.id, { state: 'back', said: { by: who, at: now, app: app.id } })
    })
    return { ok: true, deedId: deed.id, tool: deed.tool, undone: true }
  }
  if (rowChanges.length) {
    const undoRows: Change[] = []
    for (const change of rowChanges) {
      const live = box.one('row', change.item)
      const was = change.was as Row | null
      const after = change.now as Row | null
      if (!live || !was || !after) continue
      if (!stands(was, after, live)) {
        throw new OwnAiStop(pick(lang, 'Cannot undo: a person changed this product since.', 'Không hoàn tác được: có người đã sửa sản phẩm sau đó.'))
      }
      const restoredValues = { ...live.values }
      for (const key of new Set([...Object.keys(was.values), ...Object.keys(after.values)])) {
        if (!same(was.values[key], after.values[key])) {
          if (key in was.values) restoredValues[key] = was.values[key]
          else delete restoredValues[key]
        }
      }
      const restored: Row = { ...live, values: restoredValues, at: now, by: who }
      if (!same(was.article, after.article)) {
        if (was.article === undefined) delete restored.article
        else restored.article = was.article
      }
      if (!same(was.dataIssues, after.dataIssues)) {
        if (was.dataIssues === undefined) delete restored.dataIssues
        else restored.dataIssues = was.dataIssues
      }
      undoRows.push({ id: newId(), of: 'row', item: live.id, by: who, at: now, was: live, now: restored })
    }
    if (!undoRows.length) throw new OwnAiStop(pick(lang, 'Nothing left to undo.', 'Không còn gì để hoàn tác.'))
    box.take(undoRows, () => {
      box.patch('deed', deed.id, { state: 'back', said: { by: who, at: now, app: app.id } })
    })
    return { ok: true, deedId: deed.id, tool: deed.tool, undone: true }
  }
  throw new OwnAiStop(pick(lang, 'Nothing left to undo.', 'Không còn gì để hoàn tác.'))
}

function runOwnAiTool(
  box: Box,
  who: string,
  app: App,
  rules: OwnAiRules,
  name: string,
  rawArgs: unknown,
  sees: Sight,
  requestHost?: string,
): Record<string, unknown> {
  const lang = langOf(box)
  const me = box.one('person', who)
  if (!me || me.left || me.agent || me.access === 'guest') throw new OwnAiStop(closedMessage(lang))
  if (isClosedOwnAiTool(name)) throw new OwnAiStop(closedMessage(lang))
  if (isOwnAiMarketingOnly(me, rules) && !OWN_AI_MARKETING_TOOLS.has(name)) throw new OwnAiStop(closedMessage(lang))
  const def = DEF_BY_NAME.get(name)!
  if (def.writes && !appAllowsOwnAiTool(app, name, def.writes)) {
    throw new OwnAiStop(app.reads
      ? pick(lang, 'This key is read-only.', 'Khoá này chỉ có quyền đọc.')
      : pick(lang, 'This key scope does not allow this action.', 'Phạm vi của khoá này không cho phép thao tác này.'))
  }
  if (OWN_AI_SUPPLIER_TOOLS.has(name)) requireSupplierAccess(box, me)
  const given = obj(rawArgs)
  const now = Date.now()
  const directDeputy = deputyDirectOn(me, rules)
  const isDeputyOrOwner = me.access === 'owner' || isOwnAiDeputy(me, rules)
  if ((name === 'product.create_proposal' || name === 'supplier_match.propose' || name === 'supplier_match.approve' || name === 'supplier_match.refuse') && !isDeputyOrOwner) {
    throw new OwnAiStop(closedMessage(lang))
  }
  const contentDirect = (tool: string) => mayContentToolDirect(me, rules, tool)
  const once = str(given.once) || undefined
  if (def.writes && once) {
    const prior = checkOnce(box, who, app, once)
    if (prior) return { ok: true, state: prior.state, deedId: prior.id, tool: prior.tool, replayed: true }
  }

  if (name === 'undo') return runUndo(box, who, me, app, rules, given)

  if (name === 'supplier_lines.unmatched_in_stock') {
    const seller = str(given.seller).replace(/^row\//, '')
    const query = fold(str(given.query))
    const all = workOf(box, now).theirs
      .filter((one) => (!one.held || one.gone) && !one.old && !!hasIt(one.line))
      .filter((one) => !seller || one.seller === seller)
      .filter((one) => !query || fold(`${one.code} ${one.line.name} ${one.line.brand ?? ''} ${one.line.model ?? ''}`).includes(query))
      .map(safeSupplierLine)
    return paginate(all, clampPage(given.page), clampLimit(given.limit))
  }

  if (name === 'supplier_match.queue') {
    const view = given.view === 'unmatched' ? 'unmatched' : 'waiting'
    const seller = str(given.seller).replace(/^row\//, '')
    const all = workOf(box, now).theirs
      .filter((one) => !seller || one.seller === seller)
      .filter((one) => view === 'waiting'
        ? (!one.held && (one.heap === 'sure' || one.heap === 'look')) || one.heap === 'doubt'
        : (!one.held && one.heap === 'none'))
      .map((one) => {
        const target = one.held?.row ?? one.found?.row
        const product = target ? box.one('row', target) : undefined
        return {
          ...safeSupplierLine(one),
          heap: one.heap,
          ...(product ? { matchSku: product.id, matchCode: cleanText(codeOf(box, product.id)), matchName: fenceText(ourName(box, product.id)) } : {}),
          ...(one.found ? { how: one.found.how, score: one.found.score } : {}),
        }
      })
    return paginate(all, clampPage(given.page), clampLimit(given.limit))
  }

  if (name === 'supplier_match.compare') {
    const { work, their } = findTheir(box, str(given.seller), str(given.code), now)
    const skuRaw = str(given.sku)
    const targetRowId = skuRaw ? findThing(box, skuRaw).id : (their.held?.row ?? their.found?.row)
    if (!targetRowId) throw new OwnAiStop(pick(lang, 'Say which product to compare against.', 'Cần chỉ rõ sản phẩm để so sánh.'))
    const points = pointsFor(work, their, targetRowId)
    return {
      ...safeSupplierLine(their),
      matchSku: targetRowId,
      matchCode: cleanText(codeOf(box, targetRowId)),
      matchName: fenceText(ourName(box, targetRowId)),
      fields: points.map((point) => ({
        field: cleanText(String(point.fact ?? point.of)),
        status: point.is === 'same' ? 'match' : point.is === 'differs' ? 'mismatch' : 'missing',
        theirs: typeof point.theirs === 'string' ? fenceText(point.theirs) : point.theirs,
        ours: typeof point.ours === 'string' ? fenceText(point.ours) : point.ours,
      })),
    }
  }

  if (name === 'product.search') {
    const query = fold(str(given.query))
    const all = thingsOf(box)
      .filter((one) => !query || fold(`${one.code} ${one.codes.join(' ')} ${one.name} ${one.brand} ${one.group}`).includes(query))
      .map((one) => ({
        id: one.id,
        code: cleanText(one.code || one.id),
        name: fenceText(one.name),
        brand: fenceText(one.brand),
        group: cleanText(one.group),
      }))
    return paginate(all, clampPage(given.page), clampLimit(given.limit))
  }

  if (name === 'product.facts') {
    const thing = findThing(box, str(given.sku))
    const limits = limitsOf(box, me)
    const priceId = thing.table.sell?.price
    const wordsId = thing.table.sell?.words
    const canSeeRetail = !!priceId && seesCell(box, limits, thing.table.id, priceId, thing.row)
    const canSeeWords = !wordsId || seesCell(box, limits, thing.table.id, wordsId, thing.row)
    const article = safeArticleOf(thing.row.article)
    return {
      id: thing.id,
      code: cleanText(thing.code || thing.id),
      name: fenceText(maskContacts(thing.name)),
      brand: fenceText(thing.brand),
      group: cleanText(thing.group),
      description: canSeeWords ? fenceText(maskContacts(thing.words)) : '',
      specs: safeSpecsOf(box, limits, thing, true),
      photoCount: thing.pictures.length,
      ...(canSeeRetail && thing.price !== undefined ? { retailPrice: thing.price } : {}),
      ...(article ? { article } : {}),
      openIssues: (thing.row.dataIssues ?? []).filter((one) => one.open).length,
    }
  }

  if (name === 'product.profile') {
    const thing = findThing(box, str(given.sku) || str(given.san_pham))
    const limits = limitsOf(box, me)
    const wordsId = thing.table.sell?.words
    const canSeeWords = !wordsId || seesCell(box, limits, thing.table.id, wordsId, thing.row)
    const highlightsField = mapEditField(thing.table, 'highlights')
    const highlights = highlightsField && seesCell(box, limits, thing.table.id, highlightsField.id, thing.row)
      ? fenceText(maskContacts(textIn(thing.table, thing.row, highlightsField.id)))
      : ''
    const article = safeArticleOf(thing.row.article)
    return {
      id: thing.id,
      code: cleanText(thing.code || thing.id),
      name: fenceText(maskContacts(thing.name)),
      brand: fenceText(thing.brand),
      group: cleanText(thing.group),
      description: canSeeWords ? fenceText(maskContacts(thing.words)) : '',
      ...(highlights ? { highlights } : {}),
      specs: safeSpecsOf(box, limits, thing, true),
      photoCount: thing.pictures.length,
      photos: thing.pictures.filter((p) => typeof p === 'string' && isValidPhotoUrl(p)).slice(0, 20),
      ...(article ? { article } : {}),
      openIssues: (thing.row.dataIssues ?? []).filter((one) => one.open).length,
    }
  }

  if (name === 'price.sku') {
    const thing = findThing(box, str(given.sku))
    const limits = limitsOf(box, me)
    const wanted = str(given.channel) || str(given.tier)
    const channel = wanted ? (thing.table.sell?.channels ?? []).find((one) => fold(one.id) === fold(wanted) || fold(one.name) === fold(wanted)) : undefined
    if (wanted && !channel) throw new OwnAiStop(pick(lang, 'Unknown price channel.', 'Không tìm thấy kênh giá bán này.'))
    const fieldId = channel?.field ?? thing.table.sell?.price
    if (!fieldId || !seesCell(box, limits, thing.table.id, fieldId, thing.row)) throw new OwnAiStop(closedMessage(lang))
    const entry = channel ? thing.prices.find((one) => one.id === channel.id) : thing.prices[0]
    if (entry && !entry.own && thing.table.sell?.price && !seesCell(box, limits, thing.table.id, thing.table.sell.price, thing.row)) {
      throw new OwnAiStop(closedMessage(lang))
    }
    if (entry?.cents === undefined) throw new OwnAiStop(pick(lang, 'No selling price is set for this product.', 'Sản phẩm này chưa có giá bán.'))
    return {
      id: thing.id,
      code: cleanText(thing.code || thing.id),
      name: fenceText(thing.name),
      currency: entry.currency,
      sellingPrice: entry.cents / (10 ** minorDigits(entry.currency)),
      ...(channel ? { channel: cleanText(channel.name) } : {}),
    }
  }

  if (name === 'stock.find') {
    const search = str(given.search) || str(given.query)
    if (!search) throw new OwnAiStop(pick(lang, 'Search text is required.', 'Cần từ khoá tìm kiếm.'))
    const query = fold(search)
    const all = thingsOf(box)
    const matchedInStock = matchedInStockRows(box, now)
    const matches = all.filter((one) => fold(`${one.code} ${one.codes.join(' ')} ${one.name} ${one.brand} ${one.group}`).includes(query))
    const items = matches.slice(0, 8).map((one) => {
      const snap = stockSnapshotOf(one, matchedInStock)
      return {
        id: one.id,
        code: cleanText(one.code || one.id),
        name: fenceText(one.name),
        brand: fenceText(one.brand),
        group: cleanText(one.group),
        ...snap,
      }
    })
    const first = matches[0]
    const firstSnap = first ? stockSnapshotOf(first, matchedInStock) : undefined
    const alternatives = first && firstSnap && !firstSnap.sellable ? alternativesFor(box, me, first, all, matchedInStock) : []
    return {
      search,
      items,
      hasMore: matches.length > 8,
      alternatives,
    }
  }

  if (name === 'stock.sku') {
    const thing = findThing(box, str(given.sku))
    const matchedInStock = matchedInStockRows(box, now)
    return {
      id: thing.id,
      code: cleanText(thing.code || thing.id),
      name: fenceText(thing.name),
      ...stockSnapshotOf(thing, matchedInStock),
    }
  }

  if (name === 'stock.alternatives') {
    const thing = findThing(box, str(given.sku))
    const all = thingsOf(box)
    const matchedInStock = matchedInStockRows(box, now)
    return {
      id: thing.id,
      code: cleanText(thing.code || thing.id),
      name: fenceText(thing.name),
      ...stockSnapshotOf(thing, matchedInStock),
      alternatives: alternativesFor(box, me, thing, all, matchedInStock),
    }
  }

  if (name === 'know.selling_notes') {
    const limit = Math.min(10, Math.max(1, Number.isInteger(given.limit) ? Number(given.limit) : 5))
    const skuRaw = str(given.sku)
    const keyword = str(given.query) || str(given.tu_khoa)
    if (!skuRaw && !keyword) throw new OwnAiStop(pick(lang, 'Give a SKU or keyword.', 'Cần mã hàng (sku) hoặc từ khoá (tu_khoa).'))
    const notesOf = (thing: Thing) => {
      const stored = (thing.row.sellingNotes ?? [])
        .filter((n) => !n.hidden && typeof n.body === 'string' && n.body.trim())
        .sort((a, z) => (z.helpful ?? 0) - (a.helpful ?? 0) || z.day.localeCompare(a.day))
        .map((n) => ({
          kind: n.kind,
          label: NOTE_LABELS[n.kind],
          body: fenceText(maskContacts(n.body.trim())),
          helpful: n.helpful ?? 0,
          day: n.day,
        }))
      return stored
    }
    if (skuRaw) {
      const thing = findThing(box, skuRaw)
      const allNotes = notesOf(thing)
      const byKind = new Map<string, number>()
      for (const n of allNotes) byKind.set(n.kind, (byKind.get(n.kind) ?? 0) + 1)
      return {
        id: thing.id,
        code: cleanText(thing.code || thing.id),
        name: fenceText(thing.name),
        byKind: [...byKind.entries()].map(([kind, count]) => ({ kind, label: NOTE_LABELS[kind as SellingNote['kind']], count })),
        notes: allNotes.slice(0, limit),
      }
    }
    const tokens = [...new Set(fold(keyword).split(/\s+/).filter(Boolean))].slice(0, 5)
    const products = thingsOf(box)
      .map((thing) => ({ thing, allNotes: notesOf(thing) }))
      .filter(({ thing, allNotes }) => {
        if (!allNotes.length) return false
        const hay = fold(`${thing.code} ${thing.name} ${allNotes.map((n) => n.body).join(' ')}`)
        return tokens.every((tok) => hay.includes(tok))
      })
      .sort((a, z) => z.allNotes.reduce((s, n) => s + n.helpful, 0) - a.allNotes.reduce((s, n) => s + n.helpful, 0) || z.allNotes.length - a.allNotes.length)
      .slice(0, limit)
    return {
      query: cleanText(keyword),
      products: products.map(({ thing, allNotes }) => ({
        id: thing.id,
        code: cleanText(thing.code || thing.id),
        name: fenceText(thing.name),
        count: allNotes.length,
        notes: allNotes.slice(0, 3),
      })),
    }
  }

  if (name === 'content.submit') {
    const thing = findThing(box, str(given.sku) || str(given.san_pham))
    const rawKind = str(given.kind) || str(given.loai)
    const kind = SUBMIT_KINDS[rawKind]
    if (!kind) throw new OwnAiStop(pick(lang, 'Invalid content kind.', 'Loại nội dung không hợp lệ.'))
    const title = str(given.title) || str(given.tieu_de)
    const body = str(given.body) || str(given.noi_dung)
    if (!title || title.length > 200) throw new OwnAiStop(pick(lang, 'Title must be 1 to 200 characters.', 'Tiêu đề cần từ 1 đến 200 ký tự.'))
    if (!body || body.length > 20000) throw new OwnAiStop(pick(lang, 'Content must be 1 to 20,000 characters.', 'Nội dung cần từ 1 đến 20.000 ký tự.'))
    if (hasContact(title) || hasContact(body)) {
      throw new OwnAiStop(pick(lang, 'Remove phone numbers and email addresses before submitting.', 'Không được đưa số điện thoại hoặc email vào nội dung gửi duyệt.'))
    }
    const dayAgo = now - PRICE_LOCK_MS
    const recent = box.all('deed').filter((one) => one.tool === 'content.submit' && one.by === who && one.at >= dayAgo).length
    if (recent >= MAX_SUBMIT_PER_DAY) {
      throw new OwnAiStop(pick(lang, 'Daily submission limit (20) reached.', 'Đã đạt giới hạn 20 bản gửi duyệt mỗi ngày.'))
    }
    const channel = str(given.channel) || str(given.kenh)
    if (channel && !/^[a-z][a-z0-9_]{1,20}$/.test(channel)) {
      throw new OwnAiStop(pick(lang, 'Invalid channel code.', 'Mã kênh không hợp lệ.'))
    }
    const label = thing.code || thing.id
    const deed = recordDeed(
      box,
      who,
      app,
      name,
      'asks',
      pick(lang, `Content draft (${kind}) for ${label}${channel ? ` · ${channel}` : ''}`, `Bản gửi nội dung (${kind}) cho ${label}${channel ? ` · ${channel}` : ''}`),
      [],
      { once, to: 'owner' },
    )
    return { ok: true, state: 'asks', deedId: deed.id, sku: label, kind, ...(channel ? { channel } : {}) }
  }

  if (name === 'content.history') {
    const thing = findThing(box, str(given.sku) || str(given.san_pham))
    const limit = Math.min(30, Math.max(1, Number.isInteger(given.limit) ? Number(given.limit) : 10))
    const cap = (value: string) => fenceText(maskContacts(value.slice(0, 3000)))
    const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const keys = [thing.code, thing.id].filter(Boolean)
    const keyRes = keys.map((k) => new RegExp(`(?<![\\p{L}\\p{N}_-])${escapeRe(k)}(?![\\p{L}\\p{N}_-])`, 'iu'))
    const entries: { kind: string; status: string; at: number; day: string; text: string; link?: string }[] = []
    for (const deed of box.all('deed')) {
      if (deed.tool !== 'content.submit' && deed.tool !== 'product.edit' && deed.tool !== 'content.article_done') continue
      const hitByChange = deed.changes.some((c) => c.of === 'row' && c.item === thing.id)
      const hitBySubmit = deed.tool === 'content.submit' && keyRes.some((re) => re.test(deed.told))
      if (!hitByChange && !hitBySubmit) continue
      const status = deed.tool === 'content.submit' ? 'draft_waiting_review' : deed.state === 'back' ? 'undone' : deed.tool === 'product.edit' ? 'edited' : 'article_marked'
      entries.push({
        kind: deed.tool === 'content.submit' ? 'draft' : deed.tool === 'product.edit' ? 'edit' : 'article_status',
        status,
        at: deed.at,
        day: new Date(deed.at).toISOString().slice(0, 10),
        text: cap(deed.told || status),
      })
    }
    const art = thing.row.article
    if (art) {
      const safeLink = art.link && isValidPhotoUrl(art.link) ? cleanText(art.link) : undefined
      entries.push({
        kind: 'article_state',
        status: art.state === 'done' ? 'marked_done_not_auto_published' : art.state,
        at: art.day ? Date.parse(`${art.day}T00:00:00Z`) || 0 : thing.row.at,
        day: art.day ?? new Date(thing.row.at).toISOString().slice(0, 10),
        text: cap(art.state === 'done' ? 'Bài viết được đánh dấu hoàn tất.' : art.state === 'writing' ? 'Bài viết đang soạn.' : 'Sản phẩm không cần bài viết.'),
        ...(safeLink ? { link: safeLink } : {}),
      })
    }
    for (const note of thing.row.sellingNotes ?? []) {
      if (note.hidden || typeof note.body !== 'string' || !note.body.trim()) continue
      entries.push({
        kind: 'selling_note',
        status: note.kind,
        at: note.day ? Date.parse(`${note.day}T00:00:00Z`) || 0 : 0,
        day: note.day,
        text: cap(note.body),
      })
    }
    entries.sort((a, z) => z.at - a.at)
    return {
      id: thing.id,
      code: cleanText(thing.code || thing.id),
      name: fenceText(maskContacts(thing.name)),
      items: entries.slice(0, limit),
      count: entries.length,
      note: pick(lang, 'Drafts and article marks here are never labelled published automatically.', 'Bản nháp và dấu bài viết ở đây không tự được coi là đã đăng.'),
    }
  }

  if (name === 'workflow.get') {
    const KIND_TEXT: Record<'kich_ban' | 'y_tuong_video' | 'bai_viet' | 'caption', { name: string; desc: string; write: string }> = {
      kich_ban: { name: 'Kịch bản video', desc: 'Kịch bản cho một video của một sản phẩm: highlight, topic, oneshot, review hoặc tvc.', write: 'Viết kịch bản theo đúng thông số trong hồ sơ' },
      y_tuong_video: { name: 'Ý tưởng video', desc: 'Ý tưởng video ngắn cho một sản phẩm, chưa thành kịch bản.', write: 'Nghĩ ý tưởng video theo đúng thông số trong hồ sơ' },
      bai_viet: { name: 'Bài viết', desc: 'Bài viết cho website hoặc kênh khác cho một sản phẩm.', write: 'Viết bài chỉ dùng thông số trong hồ sơ' },
      caption: { name: 'Caption', desc: 'Caption ngắn cho bài đăng mạng xã hội của một sản phẩm.', write: 'Viết caption ngắn chỉ dùng thông số trong hồ sơ' },
    }
    const ALL_KINDS = Object.keys(KIND_TEXT) as (keyof typeof KIND_TEXT)[]
    const wanted = str(given.kind) || str(given.loai)
    if (wanted && !(wanted in KIND_TEXT)) {
      throw new OwnAiStop(pick(lang, 'Unknown workflow kind.', 'Loại việc không có.'))
    }
    const list = wanted ? [wanted as keyof typeof KIND_TEXT] : ALL_KINDS
    return {
      workflows: list.map((kind) => {
        const meta = KIND_TEXT[kind]
        return {
          kind,
          name: meta.name,
          description: meta.desc,
          activeSkills: [],
          skillsNote: pick(lang, 'Skill AI library is not yet available in the new version.', 'Thư viện Skill AI chưa có trong bản mới.'),
          steps: [
            { step: 1, task: 'Lấy hồ sơ sản phẩm đã duyệt (thông số công khai, ảnh)', tool: 'product.profile', available: true, approver: null },
            { step: 2, task: 'Lấy bản skill đang dùng (chưa có trong bản mới)', tool: 'skill.get', available: false, approver: null },
            { step: 3, task: 'Xem nội dung đã làm cho sản phẩm này để không lặp lại', tool: 'content.history', available: true, approver: null },
            { step: 4, task: meta.write, tool: null, available: true, approver: null },
            { step: 5, task: 'Gửi bản nháp chờ duyệt; chưa đăng gì ra ngoài', tool: 'content.submit', available: true, approver: 'owner' },
            { step: 6, task: 'Góp ý hoặc đề xuất bản skill mới (chưa có trong bản mới)', tool: 'skill.feedback / skill.propose', available: false, approver: 'owner, marketing' },
          ],
        }
      }),
    }
  }

  if (name === 'content.article_queue') {
    const brandFilter = fold(str(given.brand))
    const availableOnly = given.availableOnly !== false
    const matchedInStock = matchedInStockRows(box, now)
    const items = thingsOf(box)
      .filter((one) => !brandFilter || fold(one.brand) === brandFilter)
      .filter((one) => {
        const art = one.row.article
        if (!art) return true
        return art.state === 'writing' && art.writer === who
      })
      .map((one) => {
        const available = (one.level ?? 0) > 0 || matchedInStock.has(one.id)
        return { thing: one, available, mine: one.row.article?.state === 'writing' && one.row.article?.writer === who }
      })
      .filter((entry) => !availableOnly || entry.available || entry.mine)
      .sort((a, z) => Number(z.mine) - Number(a.mine) || Number(z.available) - Number(a.available) || a.thing.name.localeCompare(z.thing.name))
      .map(({ thing, available, mine }) => ({
        id: thing.id,
        code: cleanText(thing.code || thing.id),
        name: fenceText(thing.name),
        brand: fenceText(thing.brand),
        group: cleanText(thing.group),
        photoCount: thing.pictures.length,
        available,
        articleState: thing.row.article?.state ?? 'missing',
        ...(mine ? { writer: 'you' } : {}),
      }))
    return paginate(items, clampPage(given.page), clampLimit(given.limit))
  }

  if (name === 'supplier_match.propose') {
    const { their } = findTheir(box, str(given.seller), str(given.code), now)
    const thing = findThing(box, str(given.sku))
    const existingOther = box.all('pair').find((pair) => pair.seller === their.seller && pair.code !== their.code && standsAt(pair).held?.row === thing.id)
    if (existingOther) {
      throw new OwnAiStop(pick(
        lang,
        `Another code (${existingOther.code}) from this supplier already matches ${thing.code || thing.id}. Open ${deputyGoodsLink(thing.id)} to review.`,
        `Mã khác (${existingOther.code}) của nhà cung cấp này đã khớp với ${thing.code || thing.id}. Mở ${deputyGoodsLink(thing.id)} để xem lại.`,
      ))
    }
    const { on, step } = trial(box, who, sees, app && me)
    on.together(() => {
      sayOf(on, { seller: their.seller, code: their.code }, { to: 'held', row: thing.id, how: 'hand', ...(str(given.reason) ? { note: str(given.reason).slice(0, 300) } : {}) })
    })
    const changes = step()
    const state = directDeputy ? 'done' : 'asks'
    const deed = recordDeed(box, who, app, name, state, pick(lang, `Match ${their.code} to ${thing.code || thing.id}`, `Khớp mã ${their.code} với ${thing.code || thing.id}`), changes, { once })
    return { ok: true, state, deedId: deed.id, seller: their.seller, code: their.code, sku: thing.code || thing.id, href: deputyGoodsLink(thing.id) }
  }

  if (name === 'supplier_match.approve') {
    const rawItems = Array.isArray(given.items)
      ? given.items.map(obj)
      : (str(given.seller) && str(given.code) ? [{ seller: given.seller, code: given.code, sku: given.sku }] : [])
    if (!rawItems.length) throw new OwnAiStop(pick(lang, 'Give at least one match to approve.', 'Cần ít nhất một cặp mã để duyệt.'))
    if (rawItems.length > rules.productCap) {
      throw new OwnAiStop(pick(lang, `At most ${rules.productCap} items per call.`, `Tối đa ${rules.productCap} mục mỗi lần.`))
    }
    const work = workOf(box, now)
    // Index products once per batch instead of scanning the catalogue on every item.
    const allThings = thingsOf(box)
    const thingById = new Map(allThings.map((one) => [one.id, one]))
    const thingByCode = new Map<string, Thing>()
    for (const one of allThings) {
      if (one.code && !thingByCode.has(one.code.toUpperCase())) thingByCode.set(one.code.toUpperCase(), one)
      for (const c of one.codes) if (c && !thingByCode.has(c.toUpperCase())) thingByCode.set(c.toUpperCase(), one)
    }
    const findFast = (raw: string): Thing | undefined => {
      const k = raw.trim().replace(/^row\//, '')
      return k ? (thingById.get(k) ?? thingByCode.get(k.toUpperCase())) : undefined
    }
    const { on, step } = trial(box, who, sees, app && me)
    const approved: { seller: string; code: string; sku: string }[] = []
    const skipped: { seller: string; code: string; reason: string }[] = []
    const setAside: SetAsideItem[] = []
    const pushAside = (seller: string, code: string, reason: string, why: string, rowId?: string) => {
      skipped.push({ seller, code, reason })
      setAside.push(setAsideEntry(seller, code, reason, why, rowId))
    }
    on.together(() => {
      for (const item of rawItems) {
        const sellerId = str(item.seller).replace(/^row\//, '')
        const code = str(item.code)
        const their = work.theirs.find((one) => one.seller === sellerId && normCode(one.code) === normCode(code))
        if (!their) { pushAside(sellerId, code, 'not_found', pick(lang, 'Supplier line not found.', 'Không tìm thấy dòng nhà cung cấp.')); continue }
        const candidateRow = standsAt(box.one('pair', pairId(their.seller, their.code))).held?.row ?? their.found?.row
        if (!isCertainPair(their)) { pushAside(sellerId, their.code, 'not_certain', pick(lang, 'Match is not certain enough to approve automatically — deputy decides by hand.', 'Cặp mã chưa đủ chắc chắn để tự duyệt — phó giám đốc xem tay.'), candidateRow); continue }
        const pair = box.one('pair', pairId(their.seller, their.code))
        const held = standsAt(pair).held
        if (held?.by === who) { pushAside(sellerId, their.code, 'self_proposed', pick(lang, 'Proposed by you — review by hand.', 'Mã do chính bạn đề xuất — cần duyệt tay.'), held.row); continue }
        const expected = held?.row ?? their.found?.row
        if (!expected) { pushAside(sellerId, their.code, 'missing_product', pick(lang, 'No matching product found.', 'Chưa tìm thấy sản phẩm tương ứng.')); continue }
        const requestedRaw = str(item.sku)
        if (requestedRaw) {
          const requested = findFast(requestedRaw)
          if (!requested || requested.id !== expected) { pushAside(sellerId, their.code, 'mismatch_product', pick(lang, 'Requested product differs from the matched product.', 'Sản phẩm gửi kèm khác sản phẩm đã khớp.'), expected); continue }
        }
        const target = expected
        if (held) sayOf(on, { seller: their.seller, code: their.code }, { to: 'kept', row: target })
        else sayOf(on, { seller: their.seller, code: their.code }, { to: 'held', row: target, how: their.found?.how ?? 'barcode', ...(their.found?.score !== undefined ? { score: their.found.score } : {}) })
        approved.push({ seller: their.seller, code: their.code, sku: thingById.get(target)?.code || target })
      }
    })
    if (!approved.length) {
      return { ok: true, state: 'none', approved: [], skipped, setAside }
    }
    const state = directDeputy ? 'done' : 'asks'
    const deed = recordDeed(box, who, app, name, state, pick(lang, `Approve ${approved.length} supplier matches`, `Duyệt ${approved.length} cặp mã nhà cung cấp`), step(), { once })
    return { ok: true, state, deedId: deed.id, approved, skipped, setAside }
  }

  if (name === 'supplier_match.refuse') {
    const reason = str(given.reason)
    if (reason.length < 5 || reason.length > 300) {
      throw new OwnAiStop(pick(lang, 'Give a reason of 5 to 300 characters.', 'Cần lý do từ 5 đến 300 ký tự.'))
    }
    const { their } = findTheir(box, str(given.seller), str(given.code), now)
    const thing = findThing(box, str(given.sku))
    const tags = Array.isArray(given.tags)
      ? [...new Set(given.tags.map((one) => REFUSE_TAGS[fold(str(one)).replace(/\s+/g, '_')]).filter((one): one is NonNullable<PairStep['why']>[number] => !!one))]
      : []
    const { on, step } = trial(box, who, sees, app && me)
    on.together(() => {
      sayOf(on, { seller: their.seller, code: their.code }, { to: 'refused', row: thing.id, ...(tags.length ? { why: tags } : {}), note: reason })
    })
    const state = directDeputy ? 'done' : 'asks'
    const deed = recordDeed(box, who, app, name, state, pick(lang, `Refuse match ${their.code}`, `Từ chối khớp mã ${their.code}`), step(), { once })
    return { ok: true, state, deedId: deed.id, seller: their.seller, code: their.code, sku: thing.code || thing.id, href: deputyGoodsLink(thing.id) }
  }

  if (name === 'product.create_proposal') {
    const rawItems = Array.isArray(given.items) ? given.items.map(obj) : []
    if (!rawItems.length) throw new OwnAiStop(pick(lang, 'Give at least one supplier line.', 'Cần ít nhất một dòng nhà cung cấp.'))
    if (rawItems.length > rules.productCap) {
      throw new OwnAiStop(pick(lang, `At most ${rules.productCap} products per call.`, `Tối đa ${rules.productCap} sản phẩm mỗi lần.`))
    }
    const work = workOf(box, now)
    const picked: Their[] = []
    const skipped: { seller: string; code: string; reason: string }[] = []
    const setAside: SetAsideItem[] = []
    const pushAside = (seller: string, code: string, reason: string, why: string, rowId?: string) => {
      skipped.push({ seller, code, reason })
      setAside.push(setAsideEntry(seller, code, reason, why, rowId))
    }
    const theirIndex = new Map<string, Their>()
    for (const one of work.theirs) theirIndex.set(`${one.seller}\0${normCode(one.code)}`, one)
    for (const item of rawItems) {
      const sellerId = str(item.seller).replace(/^row\//, '')
      const code = str(item.code)
      const their = theirIndex.get(`${sellerId}\0${normCode(code)}`)
      if (!their) { pushAside(sellerId, code, 'not_found', pick(lang, 'Supplier line not found.', 'Không tìm thấy dòng nhà cung cấp.')); continue }
      if (their.held && !their.gone) {
        pushAside(sellerId, their.code, 'already_matched', pick(lang, `Already matched to ${ourName(box, their.held.row)}.`, `Đã khớp với ${ourName(box, their.held.row)}.`), their.held.row)
        continue
      }
      if (!hasIt(their.line) || their.old) {
        pushAside(sellerId, their.code, 'out_of_stock', pick(lang, 'Supplier line is out of stock or outdated.', 'Dòng nhà cung cấp đã hết hàng hoặc quá cũ.'))
        continue
      }
      // Duplicate-looking lines ('sure' or 'look') are ALWAYS set aside ALONE for the deputy — never forced as a batch card and never sent to the owner.
      if (their.heap === 'sure' || their.heap === 'look') {
        const targetRow = their.found?.row
        const targetLabel = targetRow ? ourName(box, targetRow) : ''
        pushAside(
          sellerId,
          their.code,
          'possible_duplicate',
          pick(lang, `Looks like existing product ${targetLabel || their.code} — set aside for deputy to check.`, `Có thể trùng với sản phẩm ${targetLabel || their.code} — để riêng cho phó giám đốc xem tay.`),
          targetRow,
        )
        continue
      }
      picked.push(their)
    }
    if (!picked.length) {
      return { ok: true, state: 'none', created: [], skipped, setAside }
    }
    const { on, step } = trial(box, who, sees, app && me)
    const plan = planMake(on, picked, work.theirs)
    for (const stopped of plan.stop) {
      pushAside(stopped.their.seller, stopped.their.code, stopped.stop ?? 'stopped', stopReasonVi(stopped.stop, lang), stopped.joins)
    }
    if (!plan.make.length) {
      return { ok: true, state: 'none', created: [], skipped, setAside }
    }
    const madeIds = runMake(on, plan, work.theirs, { colour: lang === 'vi' ? 'Màu' : 'Colour', family: lang === 'vi' ? 'Nhóm' : 'Family' })
    // Never carry unapproved supplier retail price into the product row via own AI.
    for (const id of madeIds) {
      const row = on.one('row', id)
      const table = row && on.one('table', row.table)
      if (!row || !table) continue
      const cleanValues = { ...row.values }
      if (table.sell?.price) delete cleanValues[table.sell.price]
      const clean: Row = { ...row, values: cleanValues }
      delete clean.priceWait
      on.put('row', clean)
    }
    const state = directDeputy ? 'done' : 'asks'
    const deed = recordDeed(box, who, app, name, state, pick(lang, `Create ${madeIds.length} products from supplier lines`, `Tạo ${madeIds.length} sản phẩm từ dòng nhà cung cấp`), step(), { once })
    const created = madeIds.map((id, idx) => {
      const their = plan.make[idx]?.their
      return { id, code: codeOf(on, id) || id, href: deputyGoodsLink(id), ...(their ? { seller: their.seller, supplierCode: their.code } : {}) }
    })
    return { ok: true, state, deedId: deed.id, created, skipped, setAside }
  }

  if (name === 'product.edit') {
    if (!directDeputy && !contentDirect(name)) throw new OwnAiStop(closedMessage(lang))
    const thing = findThing(box, str(given.sku))
    const limits = limitsOf(box, me)
    const fields = obj(given.fields)
    if (!Object.keys(fields).length) throw new OwnAiStop(pick(lang, 'Give at least one field to edit.', 'Cần ít nhất một trường để sửa.'))
    const result = applyMixedProductEdit({
      box,
      me,
      thing,
      fields,
      limits,
      isDeputy: directDeputy,
      isContentStaff: contentDirect(name),
      now,
      lang,
    })
    if (!result.changed) {
      const why = result.closed.map((c) => `${c.field}: ${c.why}`).join(' ')
      throw new OwnAiStop(why || pick(lang, 'No matching editable field exists on this product.', 'Sản phẩm không có trường tương ứng để sửa.'))
    }
    const change: Change = { id: newId(), of: 'row', item: thing.id, by: who, at: now, was: thing.row, now: result.nowRow }
    const deed = recordDeed(box, who, app, name, 'done', pick(lang, `Edit ${thing.code || thing.id}`, `Sửa ${thing.code || thing.id}`), [change], { once })
    return {
      ok: true,
      state: 'done',
      deedId: deed.id,
      sku: thing.code || thing.id,
      updated: result.updated,
      closed: result.closed,
      conflicts: result.conflicts,
    }
  }

  if (name === 'product.flag_issue') {
    if (!directDeputy && !contentDirect(name)) throw new OwnAiStop(closedMessage(lang))
    const thing = findThing(box, str(given.sku))
    const kind = str(given.kind)
    const note = str(given.note)
    if (!ISSUE_KINDS.has(kind)) throw new OwnAiStop(pick(lang, 'Unknown issue kind.', 'Loại vấn đề không hợp lệ.'))
    if (note.length < 3 || note.length > 300) throw new OwnAiStop(pick(lang, 'Give a note of 3 to 300 characters.', 'Cần ghi chú từ 3 đến 300 ký tự.'))
    const issue: DataIssue = { id: newId(), kind, note, by: who, at: now, open: true }
    const nowRow: Row = { ...thing.row, dataIssues: [...(thing.row.dataIssues ?? []), issue], at: now, by: who }
    const change: Change = { id: newId(), of: 'row', item: thing.id, by: who, at: now, was: thing.row, now: nowRow }
    const deed = recordDeed(box, who, app, name, 'done', pick(lang, `Flag data issue on ${thing.code || thing.id}`, `Báo lỗi dữ liệu ${thing.code || thing.id}`), [change], { once })
    return { ok: true, state: 'done', deedId: deed.id, sku: thing.code || thing.id, kind }
  }

  if (name === 'content.article_done') {
    if (!directDeputy && !contentDirect(name)) throw new OwnAiStop(closedMessage(lang))
    const rawItems = Array.isArray(given.items)
      ? given.items.map(obj)
      : (str(given.sku) && str(given.status) ? [{ sku: given.sku, status: given.status, link: given.link, day: given.day }] : [])
    if (!rawItems.length) throw new OwnAiStop(pick(lang, 'Give at least one article update.', 'Cần ít nhất một sản phẩm để cập nhật bài viết.'))
    if (rawItems.length > rules.productCap) {
      throw new OwnAiStop(pick(lang, `At most ${rules.productCap} articles per call.`, `Tối đa ${rules.productCap} bài viết mỗi lần.`))
    }
    const allowedHosts = allowedHostsFor(box, requestHost)
    const today = todayDay()
    const seenIds = new Set<string>()
    const changes: Change[] = []
    const updated: { id: string; code: string; status: string }[] = []
    for (const item of rawItems) {
      const thing = findThing(box, str(item.sku))
      if (seenIds.has(thing.id)) throw new OwnAiStop(pick(lang, 'Each product may appear only once per call.', 'Mỗi sản phẩm chỉ được ghi một lần mỗi lệnh.'))
      seenIds.add(thing.id)
      const rawStatus = str(item.status)
      const status: ArticleState['state'] | '' = rawStatus === 'writing' || rawStatus === 'dang_viet' ? 'writing' : rawStatus === 'done' || rawStatus === 'da_dang' ? 'done' : ''
      if (!status) throw new OwnAiStop(pick(lang, 'Status must be writing or done.', 'Trạng thái phải là đang viết hoặc đã đăng.'))
      const prior = thing.row.article
      if (prior?.state === 'not_needed') throw new OwnAiStop(pick(lang, 'This product is marked as not needing an article.', 'Sản phẩm này được đánh dấu không cần bài viết.'))
      if (prior?.state === 'done') throw new OwnAiStop(pick(lang, 'This product already has a published article.', 'Sản phẩm này đã có bài viết hoàn tất.'))
      if (prior?.state === 'writing' && prior.writer && prior.writer !== who) {
        throw new OwnAiStop(pick(lang, 'Someone else is already writing this article.', 'Người khác đang viết bài cho sản phẩm này.'))
      }
      const link = str(item.link)
      if (status === 'done') {
        if (!link || !isValidArticleLink(link, allowedHosts)) {
          throw new OwnAiStop(pick(lang, 'Published article link must be an https URL on this shop.', 'Đường dẫn bài viết đã đăng phải là liên kết https thuộc cửa hàng này.'))
        }
      } else if (link) {
        throw new OwnAiStop(pick(lang, 'Leave link empty while status is writing.', 'Không gắn đường dẫn khi trạng thái đang viết.'))
      }
      const day = str(item.day) || today
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today) {
        throw new OwnAiStop(pick(lang, 'Article date must be YYYY-MM-DD and not in the future.', 'Ngày đăng phải dạng YYYY-MM-DD và không ở tương lai.'))
      }
      const article: ArticleState = { state: status, ...(link ? { link } : {}), writer: who, day }
      const nowRow: Row = { ...thing.row, article, at: now, by: who }
      changes.push({ id: newId(), of: 'row', item: thing.id, by: who, at: now, was: thing.row, now: nowRow })
      updated.push({ id: thing.id, code: thing.code || thing.id, status })
    }
    const deed = recordDeed(box, who, app, name, 'done', pick(lang, `Update ${updated.length} article statuses`, `Cập nhật ${updated.length} trạng thái bài viết`), changes, { once })
    return { ok: true, state: 'done', deedId: deed.id, updated }
  }

  if (name === 'price.change') {
    const thing = findThing(box, str(given.sku))
    const newMajor = Number(given.price)
    if (!Number.isFinite(newMajor) || newMajor <= 0) throw new OwnAiStop(pick(lang, 'Price must be a positive number.', 'Giá mới phải là số dương.'))
    const priceId = thing.table.sell?.price
    if (!priceId) throw new OwnAiStop(pick(lang, 'This product table has no price field.', 'Bảng sản phẩm chưa có ô giá bán.'))
    const scale = 10 ** minorDigits(thing.currency)
    const newMinor = Math.round(newMajor * scale)
    const oldMinor = thing.price
    const label = cleanText(thing.code || thing.id)
    const dayAgo = now - PRICE_LOCK_MS
    const sameAsk = priceAskMessage(lang)
    // First refusal for any reason locks AI price changes on this product for 24 hours so probing cannot reveal cost or supplier price.
    const locked = box.all('deed').find((one) =>
      one.tool === 'price.change' &&
      (one.state === 'asks' || one.state === 'no') &&
      one.at >= dayAgo &&
      one.changes.some((c) => c.of === 'row' && c.item === thing.id))
    if (locked) {
      return { ok: true, state: 'asks', deedId: locked.id, sku: label, reason: sameAsk }
    }
    // 24-hour anchor price: always measure the band from the price at the start of the last 24 hours so steps never add up.
    const recentDone = box.all('deed')
      .filter((one) => one.tool === 'price.change' && one.state === 'done' && one.at >= dayAgo)
      .flatMap((one) => one.changes
        .filter((c) => c.of === 'row' && c.item === thing.id && c.was)
        .map((c) => ({ at: one.at, rawWas: (c.was as Row).values?.[priceId] })))
      .filter((entry) => typeof entry.rawWas === 'number' && Number.isFinite(entry.rawWas) && entry.rawWas > 0)
      .sort((a, z) => a.at - z.at)
    const anchorMinor = recentDone.length ? Math.round(Number(recentDone[0]!.rawWas) * scale) : oldMinor
    let passes = directDeputy && anchorMinor !== undefined && anchorMinor > 0 && newMinor > 0
    if (passes) {
      if (Math.abs(newMinor - anchorMinor!) * 100 > rules.priceBandPct * anchorMinor!) passes = false
    }
    if (passes) {
      const floorField = thing.table.fields.find((f) => ['gia_san', 'floor_price'].includes(fold(f.name).replace(/\s+/g, '_')))
      const rawFloor = floorField ? Number(thing.row.values[floorField.id]) : NaN
      if (Number.isFinite(rawFloor) && rawFloor > 0 && newMinor < Math.round(rawFloor * scale)) passes = false
    }
    let unknownCost = false
    if (passes) {
      const ownCost = lastCost(box, thing.table, thing.row)
      if (ownCost !== undefined && Number.isFinite(ownCost) && ownCost > 0) {
        if (newMinor <= ownCost) passes = false
      } else {
        const supplierPrices = (workOf(box, now).byRow.get(thing.id) ?? [])
          .filter((one) => offered(one) && !one.old && one.currency === thing.currency && typeof one.line.price === 'number' && one.line.price > 0)
          .map((one) => one.line.price!)
        if (supplierPrices.length) {
          if (newMinor <= Math.min(...supplierPrices)) passes = false
        } else {
          // Owner rule of 17 Dec: no cost and no supplier price known -> runs inside the band and is listed for the owner without telling the AI why.
          unknownCost = true
        }
      }
    }
    const nowRow: Row = { ...thing.row, values: { ...thing.row.values, [priceId]: newMajor }, at: now, by: who }
    const change: Change = { id: newId(), of: 'row', item: thing.id, by: who, at: now, was: thing.row, now: nowRow }
    if (passes) {
      const deed = recordDeed(
        box, who, app, name, 'done',
        pick(lang, `Price change for ${label}`, `Đổi giá cho ${label}`),
        [change],
        { once, ...(unknownCost ? { to: 'owner' as const } : {}) },
      )
      // Never return basis, price, cost, margin, floor, or band numbers.
      return { ok: true, state: 'done', deedId: deed.id, sku: label }
    }
    const deed = recordDeed(box, who, app, name, 'asks', pick(lang, `Price change request for ${label}`, `Chờ duyệt đổi giá cho ${label}`), [change], { once, to: 'owner' })
    return { ok: true, state: 'asks', deedId: deed.id, sku: label, reason: sameAsk }
  }

  throw new OwnAiStop(closedMessage(lang))
}

interface Ask { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }

export function speakOwnAi(
  message: unknown,
  box: Box,
  who: string,
  app: App,
  sees: Sight,
  requestHost?: string,
): { status: number; body?: unknown; deed?: string } {
  const ask = message as Ask
  const { id, method = '', params = {} } = ask ?? {}
  const meta = (params._meta ?? {}) as Record<string, unknown>
  const asked = meta[`${KEY}/protocolVersion`]
  const modern = typeof asked === 'string'
  const rules = box.one('house', 'house')?.ownAi
  const me = box.one('person', who)
  const lang = langOf(box)
  const info = { name: 'business-os', title: box.one('house', 'house')?.name ?? 'Business', version: '1.0.0' }
  const say = (result: Record<string, unknown>) => ({
    status: 200,
    body: { jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...result, _meta: { [`${KEY}/serverInfo`]: info } } : result },
  })
  const no = (code: number, words: string, status = 200, data?: unknown) => ({
    status,
    body: { jsonrpc: '2.0', ...(id === undefined ? {} : { id }), error: { code, message: words, ...(data ? { data } : {}) } },
  })
  if (!ask || typeof ask !== 'object' || Array.isArray(ask) || ask.jsonrpc !== '2.0' || typeof method !== 'string' || !method) {
    return no(-32600, 'Send one JSON-RPC 2.0 request.', 400)
  }
  if (id === undefined || id === null) return { status: 202 }
  if (modern && asked !== NEW) return no(-32022, 'Unsupported protocol version', 400, { supported: [NEW, ...OLD], requested: asked })
  const validOwnAi = rules !== null && typeof rules === 'object' && !Array.isArray(rules) && rules.on === true
  if (!validOwnAi || !me || me.left || me.agent || me.access === 'guest') return no(-32603, closedMessage(lang), 403)
  switch (method) {
    case 'initialize': {
      const wanted = String(params.protocolVersion ?? '')
      return say({
        protocolVersion: OLD.includes(wanted) ? wanted : OLD[0],
        capabilities: { tools: {} },
        serverInfo: info,
        instructions: `${pick(lang, 'Only safe catalogue, content, and matching tools are open here. Finance, cost, debt, customer, and invoice tools are done in the app.', 'Chỉ các công cụ danh mục, nội dung và khớp mã an toàn được mở ở đây. Tài chính, giá vốn, công nợ, khách hàng và hoá đơn đều làm trên app.')} ${FENCE}`,
      })
    }
    case 'server/discover':
      return say({ supportedVersions: [NEW, ...OLD], capabilities: { tools: {} }, ttlMs: 3_600_000, cacheScope: 'private' })
    case 'ping':
      return say({})
    case 'tools/list': {
      const hideSuppliers = knowsNoSuppliers(box, me)
      const isDeputyOrOwner = me.access === 'owner' || isOwnAiDeputy(me, rules)
      const marketingOnly = isOwnAiMarketingOnly(me, rules)
      const tools = OWN_AI_TOOL_DEFS
        .filter((one) => appAllowsOwnAiTool(app, one.name, one.writes))
        .filter((one) => !(hideSuppliers && OWN_AI_SUPPLIER_TOOLS.has(one.name)))
        .filter((one) => !marketingOnly || OWN_AI_MARKETING_TOOLS.has(one.name))
        .filter((one) => isDeputyOrOwner || !['product.create_proposal', 'supplier_match.propose', 'supplier_match.approve', 'supplier_match.refuse'].includes(one.name))
        .filter((one) => !(!deputyDirectOn(me, rules) && !mayContentToolDirect(me, rules, one.name) && OWN_AI_CONTENT_DIRECT.has(one.name)))
        .map(({ name, title, description, inputSchema, writes }) => ({
          name,
          title,
          description,
          inputSchema,
          annotations: writes ? { destructiveHint: false, openWorldHint: false } : { readOnlyHint: true, openWorldHint: false },
        }))
      return say({ tools, ...(modern ? { ttlMs: 3_600_000, cacheScope: 'private' } : {}) })
    }
    case 'tools/call': {
      const toolName = typeof params.name === 'string' ? params.name : ''
      if (!toolName) return no(-32602, 'Say which tool.')
      if (isClosedOwnAiTool(toolName)) {
        return say({ isError: true, content: [{ type: 'text', text: unavailableMessage(toolName, lang) }] })
      }
      try {
        const result = runOwnAiTool(box, who, app, rules, toolName, params.arguments, sees, requestHost)
        const deedId = typeof result.deedId === 'string' ? result.deedId : undefined
        return { ...say({ content: [{ type: 'text', text: asJson(result) }], structuredContent: result }), ...(deedId ? { deed: deedId } : {}) }
      } catch (error) {
        if (error instanceof OwnAiStop) return say({ isError: true, content: [{ type: 'text', text: error.message }] })
        throw error
      }
    }
    default:
      return no(-32601, `Method not found: ${method}`, modern ? 404 : 200)
  }
}

export async function ownAiHands(request: Request, message: unknown, box: Box, who: string, app: App, sees: Sight): Promise<Response> {
  const before = box.saving
  const requestHost = (() => { try { return new URL(request.url).hostname.toLowerCase() } catch { return undefined } })()
  const said = speakOwnAi(message, box, who, app, sees, requestHost)
  const now = await box.settled()
  const lost = (now !== before && now.state === 'refused') || (!!said.deed && !box.one('deed', said.deed))
  const body = lost && said.body
    ? { ...(said.body as object), result: { isError: true, content: [{ type: 'text', text: now.state === 'refused' ? now.why : 'Nothing was done. Try again.' }] } }
    : said.body
  return body === undefined ? new Response(null, { status: said.status }) : Response.json(body, { status: said.status, headers: { 'cache-control': 'no-store' } })
}
