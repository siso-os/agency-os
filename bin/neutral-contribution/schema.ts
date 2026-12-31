export const schema = 'agency-os.neutral-contribution/1'
export const licenses = ['MIT', 'Apache-2.0', 'BSD', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'Unlicense'] as const

type Scalar = string | number | boolean | null
export interface SyntheticFixture {
  id: string
  origin: 'synthetic' | 'generated'
  synthetic: true
  data: Record<string, Scalar>
}

/** A closed set of assertions over named fields. A bundle cannot supply code. */
export type Invariant = { fixtureId: string; field: string } & (
  | { op: 'equals'; expected: Scalar }
  | { op: 'atLeast' | 'atMost'; expected: number }
)

export interface NeutralContribution {
  schema: typeof schema
  contributionId: string
  targetDomain: string
  clearance: {
    license: typeof licenses[number]
    authorType: 'human' | 'team' | 'agent'
    cleanRoomEvidenceRef: string
  }
  provenance: {
    sourceKind: 'clean-room' | 'original' | 'synthetic'
    touchedPaths: string[]
    forbiddenPatternsChecked: true
  }
  behaviorContract: {
    summary: string
    invariants: Invariant[]
    syntheticFixtures: SyntheticFixture[]
  }
  adoptionMap: {
    replacesLocalPatch: boolean
    explicitTargets: string[]
    localPatchStatus: 'none' | 'unchanged' | 'modified'
    autoRetireAllowed: false
    operatorPlan?: string
  }
}

export type Reason = 'REJECT_RAW_VENDOR_DIFF' | 'REJECT_PRIVATE_OR_CLIENT_PATH' | 'REJECT_TENANT_FIXTURE'
  | 'REJECT_MISSING_CLEARANCE' | 'REJECT_MISSING_CONTRACT' | 'REJECT_AUTO_RETIRE_MODIFIED_PATCH'
  | 'REJECT_INVARIANT_FAILED'

export interface Receipt {
  verdict: 'ACCEPT' | 'REJECT'
  reasons: Reason[]
  invariantsPassed: number
  invariantsFailed: number
}
