import { useState } from "react"
import { ScrubInput } from "../arc/scrub-input/scrub-input"

export default () => {
  const [w, setW] = useState(240), [h, setH] = useState(160), [o, setO] = useState(80), [r, setR] = useState(15)
  return (
    <div style={{ display: "grid", gap: 24, width: 340, maxWidth: "100%" }}>
      <div style={{ display: "grid", placeItems: "center", height: 220 }}><div style={{ width: w * 0.7, height: h * 0.7, maxWidth: "100%", borderRadius: 18, opacity: o / 100, rotate: `${r}deg`, background: "var(--arc-foreground)" }} /></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <ScrubInput label="W" value={w} onValueChange={setW} min={40} max={320} units={["px"]} resetValue={240} />
        <ScrubInput label="H" value={h} onValueChange={setH} min={40} max={260} units={["px"]} resetValue={160} />
        <ScrubInput label="Opacity" value={o} onValueChange={setO} min={0} max={100} unit="%" />
        <ScrubInput label="Turn" value={r} onValueChange={setR} min={0} max={360} wrap unit="°" units={["°"]} />
      </div>
    </div>
  )
}
