import { TreeTable, type TreeTableColumn, type TreeTableRow } from "../arc/tree-table/tree-table"

type File = { name: string; size: number; owner: string }
const row = (id: string, name: string, size: number, owner: string, children?: TreeTableRow<File>[]): TreeTableRow<File> => ({ id, data: { name, size, owner }, children })
const ROWS = [
  row("design", "Design", 184, "Ivy", [row("logo", "Logo sheet.svg", 2, "Ivy"), row("photos", "Photographs", 166, "Sam", [row("p1", "Harbour at dawn.jpg", 88, "Sam"), row("p2", "Harbour at noon.jpg", 78, "Sam")]), row("type", "Type sizes.pdf", 16, "Ivy")]),
  row("words", "Words", 6, "Noor", [row("home", "Home page.md", 1, "Noor"), row("help", "Help pages.md", 5, "Noor")]),
  row("budget", "Budget.xlsx", 3, "Lena"), row("plan", "Plan for spring.pdf", 9, "Lena"),
]
const COLUMNS: TreeTableColumn<File>[] = [
  { id: "name", header: "Name", cell: (f) => f.name, sortValue: (f) => f.name, width: "minmax(0, 2fr)" },
  { id: "owner", header: "Owner", cell: (f) => f.owner, sortValue: (f) => f.owner, hideBelow: 460 },
  { id: "size", header: "Size", cell: (f) => `${f.size} MB`, sortValue: (f) => f.size, align: "end", width: "96px" },
]

export default () => <div style={{ width: 640, maxWidth: "100%" }}><TreeTable label="Files" rows={ROWS} columns={COLUMNS} selectable rowLabel={(f: File) => f.name} defaultExpanded={["design", "photos"]} defaultSelected={["type"]} /></div>
