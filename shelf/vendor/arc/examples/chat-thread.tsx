"use client";
import { ChatThread } from "../arc/chat-thread/chat-thread";

export function ChatThreadExample() {
  return (
    <div style={{ height: 460 }}><ChatThread participants={[{ id: "me", name: "Maya Chen" }, { id: "sam", name: "Sam Lee" }]} currentUserId="me" defaultMessages={[{ id: "m1", authorId: "sam", text: "Could we have 12 more croissants for Friday?", createdAt: "2026-12-22T09:12:00Z" }, { id: "m2", authorId: "me", text: "Yes. I have added them, 72 in all.", createdAt: "2026-12-22T09:13:00Z", status: "delivered" }]} readBy={{ sam: "m2" }} typing={["sam"]} onSend={() => {}} /></div>
  );
}
