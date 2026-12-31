import { Check, Send } from "lucide-react"
import { ActionSwap } from "../arc/action-swap/action-swap"

const wait = () => new Promise((done) => setTimeout(done, 900))

export default () => (
  <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
    <ActionSwap onAction={wait} states={[{ id: "idle", label: "Send invite", icon: <Send size={16} /> }, { id: "sent", label: "Sent", icon: <Check size={16} />, tone: "success", pendingLabel: "Sending", holdFor: 2000 }]} />
    <ActionSwap onAction={wait} states={[{ id: "follow", label: "Follow", tone: "accent" }, { id: "following", label: "Following", tone: "quiet" }]} />
  </div>
)
