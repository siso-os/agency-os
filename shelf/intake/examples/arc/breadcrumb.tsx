"use client";
import { Breadcrumb } from "../arc/breadcrumb/breadcrumb";

export function BreadcrumbExample() {
  return <Breadcrumb items={[{ label: "Orders", href: "#orders" }, { label: "December", href: "#december" }, { label: "Order 1042" }]} />;
}
