"use client";
import AnnouncementBar from "../arc/announcement-bar/announcement-bar";

export function AnnouncementBarExample() {
  return <AnnouncementBar messages={[{ id: "hours", message: "We close early on Christmas Eve, at 15:00.", action: { label: "Opening hours", href: "#hours" } }, { id: "menu", message: "The winter menu is here." }]} />;
}
