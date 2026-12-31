"use client";
import { FaqSection } from "../arc/blocks/faq-section/faq-section";

export function FaqSectionExample() {
  return (
    <FaqSection variant="search" title="Before you order" description="What people ask us most." items={[{ question: "Can I change my order?", answer: "Yes, until six the evening before." }, { question: "Do you bake without nuts?", answer: "Tuesdays and Thursdays, in a kitchen cleaned the night before." }, { question: "Can someone else collect it?", answer: "Anyone with the order number can." }]} contact={{ label: "Ask the shop", href: "#ask" }} />
  );
}
