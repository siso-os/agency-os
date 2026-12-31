"use client";
import { JsonViewer } from "../arc/json-viewer/json-viewer";

export function JsonViewerExample() {
  return (
    <JsonViewer data={{ id: "ord_1042", state: "paid", total: 42800, currency: "GBP", lines: [{ item: "Rye loaf", count: 24 }, { item: "Croissant", count: 60 }], customer: { name: "Harbour Hotel", regular: true } }} rootName="order" defaultExpandDepth={2} maxHeight={360} />
  );
}
