import { digest } from "../canonical.ts";
import type { Bundle, SourcePlan, StorePlan, RecoverySet, Admission, Switch } from "../schemas.ts";

export const run = "trial-01";
export const artifact = digest("release-next");

export function fixture(): Bundle {
  const source: SourcePlan = {
    schema: "SourcePlan.v1", run, baseArtifact: digest("release-base"), installedRoot: digest({}),
    targetArtifact: artifact, ownerRules: digest({}), allowedChanges: [], unresolved: [], immutableSql: [],
    reverseProof: { restoredRoot: digest({}), plannedRoot: digest({}), inverse: [], preserved: [] },
  };
  const store: StorePlan = {
    schema: "StorePlan.v1", run, sourcePlanDigest: digest(source), stores: ["catalog"],
    schemaBefore: digest("before"), schemaAfter: digest("after"),
    appliedDigests: [], orderedSteps: [digest("expand")], compatiblePrefixes: [0, 1], invariants: [digest("count")],
  };
  const recovery: RecoverySet = {
    schema: "RecoverySet.v1", run, protectedSnapshot: digest("snapshot"), pgSystem: "123456789",
    timeline: 1, restorePoint: "proof_0123456789abcdef01234567", walThrough: "0/3000208",
    sidecarCheckpoints: [digest("sidecar")], objectVersions: digest("versions"), deviceWatermarks: digest("devices"),
    restoredProof: { storePlanDigest: digest(store), digest: digest("restored") },
  };
  const admission: Admission = {
    schema: "Admission.v1", run, artifact, hostProfile: digest("profile"), policy: digest("policy"),
    observerProof: { recoverySetDigest: digest(recovery), digest: digest("observer") },
    checks: [{ name: "readback", passed: true }], expires: Date.UTC(2100, 0, 1),
  };
  const sw: Switch = {
    schema: "Switch.v1", run, phase: "PROBE_READ_ONLY", epoch: 5, desiredRelease: artifact,
    observedRelease: artifact, schemaDigest: store.schemaAfter, recoverySet: digest(recovery),
    possibleWrites: false, effectsHeld: true,
    lastDurableTransition: { phase: "PROBE_READ_ONLY", admissionDigest: digest(admission) },
  };
  return [source, store, recovery, admission, sw];
}
