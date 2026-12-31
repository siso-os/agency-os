"use client";
import { SiteFooter } from "../arc/blocks/site-footer/site-footer";

export function SiteFooterExample() {
  return (
    <SiteFooter brand={{ name: "Harbour Street Bakery", href: "#" }} tagline="Bread before breakfast." columns={[{ title: "Shop", links: [{ label: "Bread", href: "#bread" }, { label: "Cakes", href: "#cakes" }] }, { title: "About", links: [{ label: "Our story", href: "#story" }, { label: "Work here", href: "#work" }] }]} legal={[{ label: "Privacy", href: "#privacy" }, { label: "Terms", href: "#terms" }]} newsletter={{ onSubscribe: () => {} }} status={{ label: "Open until four", tone: "success", href: "#open" }} />
  );
}
