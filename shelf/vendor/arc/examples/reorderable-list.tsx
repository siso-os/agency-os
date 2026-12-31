import { useState } from "react"
import { ReorderableList } from "../arc/reorderable-list/reorderable-list"

export default () => {
  const [items, set] = useState([{ id: "a", title: "Paint the boat", detail: "Two coats, dry between" }, { id: "b", title: "Mend the net", detail: "Before Friday" }, { id: "c", title: "Oil the lamp" }, { id: "d", title: "Write to the harbour", detail: "They answer on Mondays" }])
  return <div style={{ width: 400, maxWidth: "100%" }}><ReorderableList items={items} onReorder={set} label="This week" /></div>
}
