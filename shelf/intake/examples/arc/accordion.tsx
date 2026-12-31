"use client";
import { Accordion } from "../arc/accordion/accordion";

export function AccordionExample() {
  return (
    <Accordion size="lg" items={[{ title: "Can I change my order?", content: "Yes, until six the evening before." }, { title: "Do you bake without nuts?", content: "Tuesdays and Thursdays, in a kitchen cleaned the night before." }, { title: "Can someone else collect it?", content: "Anyone with the order number can." }]} />
  );
}
