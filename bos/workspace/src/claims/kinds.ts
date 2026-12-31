// origin: siso build. What Sale claims keeps (`saleclaim`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** A picture that proves the sale. `file` is the kept file; `sha` is what the picture was when it was sent, so a swapped one shows. */
export interface ClaimProof { file: string; name: string; type: string; size: number; sha: string }
/** A sale somebody made outside this app and wants to be paid for. `amount` is in the smallest unit of its money. Not a warranty claim: those stand in After the sale. */
export interface ClaimRecord {
  id: string
  channel: string
  ref: string
  soldAt: number
  amount: number
  currency: string
  words: string
  proofs: ClaimProof[]
  state: 'submitted' | 'approved' | 'rejected' | 'paid'
  changed: number
  yes?: { by: string; at: number; note?: string }
  no?: { by: string; at: number; why: string }
  paid?: { by: string; at: number; ref: string; note?: string }
  by: string
  at: number
}

export const claims = defineModuleKinds({
  id: 'claims',
  page: { few: true, group: 'purse', after: 'repeats' },
  kinds: {
    // No role's part stands over a claim: anybody may send one, and `server.ts` says whose each is to see.
    saleclaim: kind<ClaimRecord>(null, { href: (id) => to('claims', id), name: (one) => one.ref }),
  },
})
