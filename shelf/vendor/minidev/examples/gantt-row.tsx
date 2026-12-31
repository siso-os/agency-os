import { GanttRow } from "../ui/gantt-row"

export default () => (
  <div style={{ display: "grid", gap: 8, width: "100%" }}>
    <GanttRow label="Plan" start={0} end={4} max={14} />
    <GanttRow label="Design" start={3} end={8} max={14} />
    <GanttRow label="Build" start={6} end={13} max={14} />
  </div>
)
