"use client";
import { useState } from "react";
import { KanbanBoard, KanbanCard, KanbanCards, KanbanHeader, KanbanProvider } from "../kibo-ui/kanban";

const columns = [{ id: "new", name: "New" }, { id: "baking", name: "Baking" }, { id: "ready", name: "Ready" }];
const start = [["Rye loaf, 24", "new"], ["Birthday cake", "new"], ["Croissants, 60", "baking"], ["Mince pies, 120", "baking"], ["Sourdough, 12", "ready"]].map(([name = "", column = ""], i) => ({ id: `${i + 1}`, name, column }));

export function KanbanExample() {
  const [data, setData] = useState(start);
  return <KanbanProvider columns={columns} data={data} onDataChange={setData}>{(column) => (<KanbanBoard id={column.id} key={column.id}><KanbanHeader>{column.name}</KanbanHeader><KanbanCards id={column.id}>{(card: (typeof start)[number]) => <KanbanCard key={card.id} {...card} />}</KanbanCards></KanbanBoard>)}</KanbanProvider>;
}
