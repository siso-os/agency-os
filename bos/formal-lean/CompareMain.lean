import AgencyRules.MoneyRounding
import AgencyRules.SplitConservation

open AgencyRules.MoneyRounding
open AgencyRules.SplitConservation

private def evalLine (line : String) : String :=
  match line.trim.splitOn " " with
  | ["roundHalfUp", ns, ds] =>
    match ns.toNat?, ds.toNat? with
    | some n, some d => toString (roundHalfUpNat n d)
    | _, _ => "ERR"
  | ["roundTo", as_, ss] =>
    match as_.toNat?, ss.toNat? with
    | some a, some s => toString (roundToNat a s)
    | _, _ => "ERR"
  | ["splitMinor", ts, ps] =>
    match ts.toNat?, ps.toNat? with
    | some t, some p => String.intercalate "," ((splitMinorNat t p).map toString)
    | _, _ => "ERR"
  | _ => "ERR"

private partial def loop (stdin : IO.FS.Stream) : IO Unit := do
  let line ← stdin.getLine
  if line.isEmpty then
    return
  let trimmed := line.trim
  if !trimmed.isEmpty then
    IO.println (evalLine trimmed)
  loop stdin

def main : IO Unit := do
  let stdin ← IO.getStdin
  loop stdin
