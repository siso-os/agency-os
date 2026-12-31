/-
  Formal specification and Lean 4.16 kernel proofs for Agency OS rounding rules:
    1. `roundHalfUpNat` -> tied to `roundHalfUpDiv` in `bos/src/money/exact.ts`
    2. `roundToNat`     -> tied to `roundTo` in `bos/workspace/src/till/cash.ts`
  Zero `sorry`, zero custom axioms, zero `native_decide`.
-/
namespace AgencyRules.MoneyRounding

/-- Exact half-up integer division matching `roundHalfUpDiv` in `exact.ts` on non-negative integers. -/
def roundHalfUpNat (n d : Nat) : Nat :=
  (2 * n + d) / (2 * d)

/-- Exact coin-step cash rounding matching `roundTo` in `till/cash.ts` on non-negative integers. -/
def roundToNat (a s : Nat) : Nat :=
  if s > 1 then ((2 * a + s) / (2 * s)) * s else a

/-- Half-up division is always within half a unit of the exact rational `n / d`, with exact ties rounding up. -/
theorem roundHalfUpNat_error_le_half (n d : Nat) (hd : d > 0) :
    2 * roundHalfUpNat n d * d ≤ 2 * n + d ∧ 2 * n < 2 * roundHalfUpNat n d * d + d := by
  unfold roundHalfUpNat
  have h2d : 2 * d > 0 := by omega
  have hmod : (2 * n + d) % (2 * d) < 2 * d := Nat.mod_lt _ h2d
  have hdiv : 2 * d * ((2 * n + d) / (2 * d)) + (2 * n + d) % (2 * d) = 2 * n + d :=
    Nat.div_add_mod (2 * n + d) (2 * d)
  have hcomm : 2 * ((2 * n + d) / (2 * d)) * d = 2 * d * ((2 * n + d) / (2 * d)) := by
    rw [Nat.mul_right_comm]
  omega

/-- Exact midpoints `(k * (2 * d) + d) / (2 * d)` always round up to `k + 1`. -/
theorem roundHalfUpNat_half_rounds_up (k d : Nat) (hd : d > 0) :
    roundHalfUpNat (k * (2 * d) + d) (2 * d) = k + 1 := by
  unfold roundHalfUpNat
  have h4d : 2 * (2 * d) > 0 := by omega
  have hrew : 2 * (k * (2 * d) + d) + 2 * d = (k + 1) * (2 * (2 * d)) := by
    have h1 : 2 * (k * (2 * d) + d) = k * (2 * (2 * d)) + 2 * d := by
      rw [Nat.mul_add, Nat.mul_left_comm]
    rw [h1, Nat.add_assoc]
    have h2 : 2 * d + 2 * d = 1 * (2 * (2 * d)) := by omega
    rw [h2, ← Nat.add_mul]
  rw [hrew, Nat.mul_div_cancel _ h4d]

/-- Rounded cash is always an exact multiple of the coin step `s`. -/
theorem roundToNat_dvd (a s : Nat) (hs : s > 1) : s ∣ roundToNat a s := by
  unfold roundToNat
  simp [hs]
  exact Nat.dvd_mul_left s ((2 * a + s) / (2 * s))

/-- Cash rounding adjustment never exceeds half a coin step (`|round| * 2 <= step`, matching `wrongCash`). -/
theorem roundToNat_error_le_half (a s : Nat) (hs : s > 1) :
    2 * roundToNat a s ≤ 2 * a + s ∧ 2 * a < 2 * roundToNat a s + s := by
  unfold roundToNat
  simp only [hs, ↓reduceIte]
  have h := roundHalfUpNat_error_le_half a s (by omega)
  unfold roundHalfUpNat at h
  have hcomm : 2 * ((2 * a + s) / (2 * s) * s) = 2 * ((2 * a + s) / (2 * s)) * s := by
    rw [Nat.mul_assoc]
  omega

/-- Cash rounding is monotone: a larger amount never rounds below a smaller amount. -/
theorem roundToNat_monotone (a b s : Nat) (hab : a ≤ b) :
    roundToNat a s ≤ roundToNat b s := by
  unfold roundToNat
  split
  · rename_i hs
    have h2s : 2 * s > 0 := by omega
    have hda := Nat.div_add_mod (2 * a + s) (2 * s)
    have hdb := Nat.div_add_mod (2 * b + s) (2 * s)
    have hma := Nat.mod_lt (2 * a + s) h2s
    have hmb := Nat.mod_lt (2 * b + s) h2s
    have hq : (2 * a + s) / (2 * s) ≤ (2 * b + s) / (2 * s) := by
      apply Nat.le_of_not_lt
      intro hlt
      have hgt : (2 * b + s) / (2 * s) + 1 ≤ (2 * a + s) / (2 * s) := hlt
      have hmul : 2 * s * ((2 * b + s) / (2 * s) + 1) ≤ 2 * s * ((2 * a + s) / (2 * s)) :=
        Nat.mul_le_mul_left (2 * s) hgt
      rw [Nat.mul_add, Nat.mul_one] at hmul
      omega
    exact Nat.mul_le_mul_right s hq
  · exact hab

end AgencyRules.MoneyRounding
