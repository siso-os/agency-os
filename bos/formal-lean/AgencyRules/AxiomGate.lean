/-
  Axiom audit gate for Agency OS formal proofs in `bos/formal-lean/`.
  Verified by Bedrock's `bos/bin/verify/formal-lean/verify.ts` (zero sorryAx, zero ofReduceBool,
  zero custom axioms).
-/
import AgencyRules.MoneyRounding
import AgencyRules.SplitConservation

#print axioms AgencyRules.MoneyRounding.roundHalfUpNat_error_le_half
#print axioms AgencyRules.MoneyRounding.roundHalfUpNat_half_rounds_up
#print axioms AgencyRules.MoneyRounding.roundToNat_dvd
#print axioms AgencyRules.MoneyRounding.roundToNat_error_le_half
#print axioms AgencyRules.MoneyRounding.roundToNat_monotone
#print axioms AgencyRules.SplitConservation.splitMinorNat_length
#print axioms AgencyRules.SplitConservation.splitMinorNat_sum
#print axioms AgencyRules.SplitConservation.splitMinorNat_fair
