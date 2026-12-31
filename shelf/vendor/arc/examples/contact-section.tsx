"use client";
import { ContactSection } from "../arc/blocks/contact-section/contact-section";

export function ContactSectionExample() {
  return (
    <ContactSection title="Talk to the shop" description="We answer the same day, before four." topics={["An order", "A big event", "Something else"]} onSubmit={async () => {}} />
  );
}
