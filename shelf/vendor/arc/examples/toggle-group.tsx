import { useState } from "react"
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Underline } from "lucide-react"
import { ToggleGroup, ToggleGroupItem } from "../arc/toggle-group/toggle-group"

export default () => {
  const [marks, setMarks] = useState<string[]>(["bold", "italic"]), [side, setSide] = useState("left")
  return (
    <div style={{ display: "grid", justifyItems: "center", gap: 28 }}>
      <p style={{ margin: 0, width: 300, fontSize: 24, lineHeight: 1.3, textAlign: side as "left", fontWeight: marks.includes("bold") ? 600 : 400, fontStyle: marks.includes("italic") ? "italic" : "normal", textDecoration: marks.includes("underline") ? "underline" : "none" }}>The tide is out until six.</p>
      <div style={{ display: "flex", gap: 8 }}>
        <ToggleGroup type="multiple" label="Text style" value={marks} onValueChange={setMarks}><ToggleGroupItem value="bold" label="Bold"><Bold /></ToggleGroupItem><ToggleGroupItem value="italic" label="Italic"><Italic /></ToggleGroupItem><ToggleGroupItem value="underline" label="Underline"><Underline /></ToggleGroupItem></ToggleGroup>
        <ToggleGroup label="Alignment" value={side} onValueChange={setSide}><ToggleGroupItem value="left" label="Left"><AlignLeft /></ToggleGroupItem><ToggleGroupItem value="center" label="Centre"><AlignCenter /></ToggleGroupItem><ToggleGroupItem value="right" label="Right"><AlignRight /></ToggleGroupItem></ToggleGroup>
      </div>
    </div>
  )
}
