import { Flame, Heart, PartyPopper, ThumbsUp } from "lucide-react"
import { Reactions } from "../arc/reactions/reactions"

const OPTIONS = [{ id: "like", label: "Like", icon: ThumbsUp }, { id: "love", label: "Love", icon: Heart }, { id: "party", label: "Celebrate", icon: PartyPopper }, { id: "fire", label: "Fire", icon: Flame }]

export default () => (
  <div style={{ display: "grid", gap: 14, width: 400, maxWidth: "100%" }}>
    <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>The new lamp is up on the pier. You can see it from the far side of the bay.</p>
    <Reactions options={OPTIONS} defaultValue={[{ id: "like", count: 12, reacted: false }, { id: "love", count: 5, reacted: true }, { id: "party", count: 2, reacted: false }]} />
  </div>
)
