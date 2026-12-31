/-
  Formal specification and Lean 4.16 kernel proofs for Agency OS minor-unit splitting:
    `splitMinorNat` -> tied to `splitMinor` in `bos/src/money/exact.ts`
  Zero `sorry`, zero custom axioms, zero `native_decide`.
-/
namespace AgencyRules.SplitConservation

/-- Sum of a list of natural numbers (total minor units). -/
def sumNat : List Nat → Nat
  | [] => 0
  | x :: xs => x + sumNat xs

private theorem sumNat_append (xs ys : List Nat) :
    sumNat (xs ++ ys) = sumNat xs + sumNat ys := by
  induction xs with
  | nil => simp [sumNat]
  | cons x xs ih => simp [sumNat, ih, Nat.add_assoc]

/-- Exact equal minor-unit split placing remainder units on the first `total % parts` shares,
    matching `splitMinor` in `bos/src/money/exact.ts` on non-negative totals. -/
def splitMinorNat (total parts : Nat) : List Nat :=
  (List.range parts).map (fun i => if i < total % parts then total / parts + 1 else total / parts)

/-- The split always produces exactly `parts` shares. -/
theorem splitMinorNat_length (total parts : Nat) :
    (splitMinorNat total parts).length = parts := by
  unfold splitMinorNat
  simp

private theorem sum_range_split (n q r : Nat) :
    sumNat ((List.range n).map (fun i => if i < r then q + 1 else q)) = n * q + Nat.min n r := by
  induction n with
  | zero => simp [sumNat]
  | succ k ih =>
    rw [List.range_succ, List.map_append, sumNat_append, ih]
    simp only [List.map_cons, List.map_nil, sumNat, Nat.add_zero]
    by_cases hk : k < r
    · simp only [hk, ↓reduceIte]
      have hm1 : Nat.min k r = k := Nat.min_eq_left (by omega)
      have hm2 : Nat.min (k + 1) r = k + 1 := Nat.min_eq_left (by omega)
      rw [hm1, hm2, Nat.succ_mul]
      omega
    · simp only [hk, ↓reduceIte]
      have hm1 : Nat.min k r = r := Nat.min_eq_right (by omega)
      have hm2 : Nat.min (k + 1) r = r := Nat.min_eq_right (by omega)
      rw [hm1, hm2, Nat.succ_mul]
      omega

/-- Exact conservation: the sum of all split shares ALWAYS equals `total` to the last minor unit. -/
theorem splitMinorNat_sum (total parts : Nat) (hp : parts > 0) :
    sumNat (splitMinorNat total parts) = total := by
  unfold splitMinorNat
  rw [sum_range_split]
  have hmod : total % parts < parts := Nat.mod_lt total hp
  have hm : Nat.min parts (total % parts) = total % parts := Nat.min_eq_right (Nat.le_of_lt hmod)
  rw [hm]
  exact Nat.div_add_mod total parts

/-- Every share lies within `[total / parts, total / parts + 1]`: shares differ by at most 1 minor unit. -/
theorem splitMinorNat_fair (total parts x : Nat) (hx : x ∈ splitMinorNat total parts) :
    total / parts ≤ x ∧ x ≤ total / parts + 1 := by
  unfold splitMinorNat at hx
  rw [List.mem_map] at hx
  rcases hx with ⟨i, _, rfl⟩
  split <;> omega

end AgencyRules.SplitConservation
