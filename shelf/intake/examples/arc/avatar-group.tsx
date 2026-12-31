"use client";
import { AvatarGroup } from "../arc/avatar-group/avatar-group";

export function AvatarGroupExample() {
  return (
    <AvatarGroup members={[{ name: "Maya Chen", status: "online" as const }, { name: "Leo Park" }, { name: "Sara Ruiz" }, { name: "Tom Hale" }, { name: "Ines Ma" }]} max={3} label="On shift" />
  );
}
