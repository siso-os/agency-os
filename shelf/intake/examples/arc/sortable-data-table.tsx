"use client";
import { SortableDataTable } from "../arc/sortable-data-table/sortable-data-table";

const orders = [{ id: "1042", name: "Harbour Hotel", owner: "Maya", total: 428 }, { id: "1043", name: "The Net Loft", owner: "Leo", total: 96 }, { id: "1044", name: "Quay School", owner: "Maya", total: 212 }, { id: "1045", name: "Ada Wells", owner: "Sara", total: 38 }];

export function SortableDataTableExample() {
  return (
    <SortableDataTable rows={orders} rowKey="id" caption="Orders" columns={[{ key: "name", label: "For" }, { key: "owner", label: "Taken by" }, { key: "total", label: "Total, £" }]} defaultSort={{ key: "total", direction: "desc" }} selectable itemName={{ one: "order", other: "orders" }} />
  );
}
