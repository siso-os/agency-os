"use client";
import { ColumnMapper } from "../ui/column-mapper";

export function ColumnMapperExample() {
  return <ColumnMapper columns={[{ heading: "Name", values: ["Ana Reyes", "Tom Hale", "Priya Shah"] }, { heading: "E-mail", values: ["ana@example.com", "tom@example.com", "priya@example.com"] }, { heading: "Joined", values: ["03/04/2026", "18/06/2026", "21/11/2026"] }]} fields={[{ key: "name", label: "Full name", required: true, kind: "text" }, { key: "email", label: "Email", required: true, kind: "email" }, { key: "joined", label: "Joined on", kind: "date" }]} defaultValue={[{ field: "name" }, { field: "email" }, { field: "joined" }]} />;
}
