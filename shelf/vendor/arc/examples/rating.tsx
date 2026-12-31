import { useState } from "react"
import { Rating } from "../arc/rating/rating"

export default () => { const [stars, set] = useState(4); return <div style={{ display: "grid", gap: 28 }}><Rating label="How was your stay?" value={stars} onChange={set} /><Rating label="Everyone else" value={4.5} allowHalf readOnly /></div> }
