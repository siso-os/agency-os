"use client";
import { Archive, MailOpen } from "lucide-react";
import { SwipeActions, SwipeActionsRow } from "../arc/swipe-actions/swipe-actions";

export function SwipeActionsExample() {
  return (
    <SwipeActions label="Messages">{[["1", "Harbour Hotel", "Could we have 12 more croissants?"], ["2", "Ada Wells", "Thank you for the cake"], ["3", "Quay School", "No bread on Monday, please"]].map(([id, name, says]) => <SwipeActionsRow key={id} label={name!} leading={[{ label: "Unread", icon: <MailOpen size={18} />, tone: "accent", keepRow: true, onSelect: () => {} }]} trailing={[{ label: "File away", icon: <Archive size={18} />, tone: "danger", onSelect: () => {} }]}><div style={{ padding: "14px 16px" }}><b>{name}</b><div style={{ color: "var(--sys-ink-muted)" }}>{says}</div></div></SwipeActionsRow>)}</SwipeActions>
  );
}
