"use client";
import { useState } from "react";
import { ListGroup, ListHeader, ListItem, ListItems, ListProvider } from "../kibo-ui/list";

const groups = [{ id: "today", name: "Today", color: "var(--chart-1)" }, { id: "later", name: "Later", color: "var(--chart-2)" }];
const start = [["Call the flour supplier", "today"], ["Fix the front light", "today"], ["Order gift boxes", "later"], ["Book the window cleaner", "later"]].map(([name = "", group = ""], i) => ({ id: `${i + 1}`, name, group }));

export function ListExample() {
  const [items, setItems] = useState(start);
  return <ListProvider onDragEnd={({ active, over }) => over && setItems((was) => was.map((item) => (item.id === active.id ? { ...item, group: String(over.id) } : item)))}>{groups.map((group) => (<ListGroup id={group.id} key={group.id}><ListHeader name={group.name} color={group.color} /><ListItems>{items.filter((item) => item.group === group.id).map((item, index) => (<ListItem key={item.id} id={item.id} name={item.name} index={index} parent={group.id} />))}</ListItems></ListGroup>))}</ListProvider>;
}
