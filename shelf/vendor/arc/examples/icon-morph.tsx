import { useState } from "react"
import { IconMorph, type IconMorphName } from "../arc/icon-morph/icon-morph"

const NAMES: [IconMorphName, string][] = [["menu", "Menu"], ["play", "Play"], ["plus", "Add"], ["copy", "Copy"], ["theme", "Dark"], ["chevron", "Open"], ["bell", "Alerts"], ["heart", "Like"]]

export default () => {
  const [on, set] = useState<string[]>(["play", "theme", "heart"])
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, width: 380, maxWidth: "100%" }}>
      {NAMES.map(([name, says]) => {
        const is = on.includes(name)
        return <button key={name} type="button" aria-pressed={is} onClick={() => set(is ? on.filter((n) => n !== name) : [...on, name])}
          style={{ display: "grid", placeItems: "center", gap: 10, padding: "18px 0 14px", border: 0, borderRadius: 16, background: "var(--arc-surface)", boxShadow: "0 0 0 1px var(--arc-border)", color: "var(--arc-foreground)", font: "inherit", fontSize: 14, cursor: "pointer" }}><IconMorph name={name} state={is} size={26} />{says}</button>
      })}
    </div>
  )
}
