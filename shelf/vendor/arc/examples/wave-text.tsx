import { WaveText } from "../arc/wave-text/wave-text"

export default () => <div style={{ display: "grid", gap: 20, justifyItems: "center", fontSize: "clamp(2.5rem, 7vw, 4.5rem)", fontWeight: 600, letterSpacing: "-.045em", lineHeight: 1 }}><WaveText as="h2" text="Ride the wave" /><WaveText as="p" text="Hop along" variant="bounce" /><WaveText as="p" text="Come apart" variant="scatter" /></div>
