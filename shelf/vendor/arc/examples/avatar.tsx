"use client";
import { Avatar } from "../arc/avatar/avatar";

export function AvatarExample() {
  return (
    <div style={{ display: "flex", gap: 14, alignItems: "center" }}><Avatar name="Maya Chen" size="sm" /><Avatar name="Leo Park" status="online" /><Avatar name="Sara Ruiz" size="lg" status="online" /></div>
  );
}
