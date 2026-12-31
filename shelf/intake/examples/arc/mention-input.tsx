"use client";
import MentionInput from "../arc/mention-input/mention-input";

export function MentionInputExample() {
  return <div style={{ width: "min(100%, 30rem)" }}><MentionInput placeholder="Write to the team, @ to name one" people={[{ id: "ana", name: "Ana Reyes", role: "Shop lead" }, { id: "tom", name: "Tom Hale", role: "Kitchen" }]} channels={[{ id: "floor", name: "shop-floor", members: 14 }, { id: "orders", name: "orders", members: 6 }]} /></div>;
}
