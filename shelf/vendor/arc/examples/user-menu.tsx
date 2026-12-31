"use client";
import { CreditCard, Settings, UserRound } from "lucide-react";
import { UserMenu } from "../arc/user-menu/user-menu";

export function UserMenuExample() {
  return (
    <div style={{ display: "flex", justifyContent: "flex-start" }}><UserMenu user={{ name: "Maya Chen", email: "maya@example.com", plan: "Pro" }} showName align="start" items={[{ label: "Profile", icon: <UserRound size={16} />, onSelect: () => {} }, { label: "Settings", icon: <Settings size={16} />, keys: ["⌘", ","], onSelect: () => {} }, { label: "Paying", icon: <CreditCard size={16} />, onSelect: () => {} }]} onSignOut={() => {}} /></div>
  );
}
