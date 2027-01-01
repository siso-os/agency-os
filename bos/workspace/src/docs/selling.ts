// origin: siso build. Product selling notes stored as Docs (Doc.selling): one store, one search, one permission rule.
import type { Box } from '../base/box.ts'
import { isAbove, isOwner, type World } from '../base/line.ts'
import type { Doc, Lang, Person } from '../base/model.ts'
import { seenBy } from '../base/seen.ts'
import type { SellingNoteKind } from './kinds.ts'
import { makeDoc } from './pages.ts'
import { textOf, write } from './write.ts'

export const SELLING_KINDS: readonly { id: SellingNoteKind; en: string; vi: string }[] = [
  { id: 'key_ban', en: 'Selling point', vi: 'Key bán' },
  { id: 'cau_hoi', en: 'Customer question', vi: 'Câu hỏi khách' },
  { id: 'kinh_nghiem', en: 'Experience', vi: 'Kinh nghiệm' },
  { id: 'usp', en: 'Strength', vi: 'Điểm mạnh' },
  { id: 'cong_thuc', en: 'Content hook', vi: 'Công thức nội dung' },
]

export const sellingKindLabel = (kind: SellingNoteKind, lang: Lang): string => {
  const found = SELLING_KINDS.find((one) => one.id === kind)
  return found ? (lang === 'vi' ? found.vi : found.en) : kind
}

const PHONE_RE = /(?<!\d)(?:\+?84[\s.,_()/-]*(?:\(?0\)?[\s.,_()/-]*)?|\(?0)(?:[\s.,_()/-]*\d){8,10}(?!\d)/
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i
const ADDRESS_RE = /(?:^|[\s,;:])(?:địa\s+chỉ|dia\s+chi|số\s+nhà|so\s+nha|đường|phố|ngõ|ngách|hẻm|phường|quận|duong|pho|ngo|ngach|hem|phuong|quan)\s*:?\s*[^\n,;]{0,28}\d|\b\d{1,4}(?:\/\d{1,4})?\s+[^\n,;]{2,28},\s*(?:q\.?\s*\d|p\.|phường|quận|xã|huyện|tỉnh|tp\.?\s*hcm|hà\s*nội)/i

function normaliseForPii(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/\s*(?:\[\s*at\s*\]|\(\s*at\s*\)|\ba\s+còng\b|\ba\s+cong\b)\s*/gi, '@')
    .replace(/\s*(?:\[\s*dot\s*\]|\(\s*dot\s*\))\s*/gi, '.')
    .replace(/\s*(?:\bchấm\s+com\b|\bcham\s+com\b)\s*/gi, '.com')
    .replace(/\s*@\s*/g, '@')
    .replace(/\s*\.\s*(?=[a-z]{2,}\b)/gi, '.')
    .replace(/(?<![a-z0-9])o(?=\d{2}[\s.,_()/-]*\d)/gi, '0')
}

/** Rejects customer phone numbers, emails, and street addresses in shared product selling notes. */
export function looksLikeCustomerPii(raw: string): 'phone' | 'email' | 'address' | null {
  const text = normaliseForPii(raw)
  if (PHONE_RE.test(text)) return 'phone'
  if (EMAIL_RE.test(text)) return 'email'
  if (ADDRESS_RE.test(text)) return 'address'
  return null
}

export function canHideSellingNote(here: World, me: Person | undefined, doc: Doc): boolean {
  if (!me || me.agent || me.access === 'guest') return false
  return isOwner(me) || doc.by === me.id || isAbove(here, me.id, doc.by)
}

/** Author may take back their own hiding, never an owner's or someone else's. */
export function canUnhideSellingNote(here: World, me: Person | undefined, doc: Doc): boolean {
  if (!me || me.agent || me.access === 'guest' || !doc.selling?.hiddenBy) return false
  if (doc.selling.hiddenBy === me.id || isOwner(me)) return true
  const hider = here.one('person', doc.selling.hiddenBy)
  if (hider && isOwner(hider)) return false
  return isAbove(here, me.id, doc.by)
}

export function sellingVoteCount(doc: Pick<Doc, 'selling'>): number {
  return Object.keys(doc.selling?.votes ?? {}).length
}

/** Readable selling notes for one product row, sorted by useful votes desc then newest first. */
export function sellingNotesFor(box: Box, rowId: string, me: Person | undefined): Doc[] {
  const who = me?.id ?? box.me
  const one = <K extends import('../base/model.ts').Kind>(of: K, id: string | null | undefined) => box.one(of, id)
  return box.all('doc')
    .filter((doc) => !doc.bin && doc.selling?.row === rowId && seenBy(one, who, 'doc', doc))
    .filter((doc) => !doc.selling?.hiddenBy || canHideSellingNote(box, me, doc))
    .sort((a, z) => Number(!!a.selling?.hiddenBy) - Number(!!z.selling?.hiddenBy) || sellingVoteCount(z) - sellingVoteCount(a) || z.made - a.made)
}

export function sellingNoteBody(doc: Doc): string {
  return textOf(doc.body).trim()
}

export type AddSellingResult = { ok: true; doc: Doc } | { ok: false; error: string }

export function addSellingNote(box: Box, rowId: string, kind: SellingNoteKind, rawText: string, lang: Lang): AddSellingResult {
  const text = rawText.trim()
  if (!text) return { ok: false, error: lang === 'vi' ? 'Hãy nhập nội dung ghi chú.' : 'Write the note first.' }
  if (looksLikeCustomerPii(text)) {
    return {
      ok: false,
      error: lang === 'vi'
        ? 'Không lưu số điện thoại, email hoặc địa chỉ khách vào ghi chú bán hàng.'
        : 'Do not save customer phone numbers, emails, or street addresses in selling notes.',
    }
  }
  const title = text.replace(/\s+/g, ' ').slice(0, 80)
  const doc = makeDoc(box, {
    title,
    body: write(text),
    selling: { row: rowId, kind, votes: {} },
  })
  return { ok: true, doc }
}

/** Toggle the caller's own "Hữu ích" vote on someone else's selling note. */
export function toggleUsefulVote(box: Box, doc: Doc): boolean {
  if (!doc.selling || doc.by === box.me) return false
  const votes = { ...doc.selling.votes }
  if (votes[box.me]) delete votes[box.me]
  else votes[box.me] = Date.now()
  box.patch('doc', doc.id, { selling: { ...doc.selling, votes } })
  return true
}

/** Hide or unhide a selling note without deleting it. */
export function setSellingNoteHidden(box: Box, doc: Doc, hidden: boolean): boolean {
  const me = box.one('person', box.me)
  if (!doc.selling) return false
  if (hidden ? !canHideSellingNote(box, me, doc) : !canUnhideSellingNote(box, me, doc)) return false
  const { hiddenBy: _b, hiddenAt: _a, ...rest } = doc.selling
  if (hidden) {
    const at = Date.now()
    box.patch('doc', doc.id, { selling: { ...rest, hiddenBy: box.me, hiddenAt: at }, shelf: at })
  } else {
    box.patch('doc', doc.id, { selling: rest, shelf: undefined })
  }
  return true
}
