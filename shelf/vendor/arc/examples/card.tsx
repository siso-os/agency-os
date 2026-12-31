"use client";
import { Avatar } from "../arc/avatar/avatar";
import { Card } from "../arc/card/card";

/** A picture drawn here, so the example needs no file. Give it the address of yours. */
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 160 100"><rect width="160" height="100" fill="#f6d7b8"/><circle cx="118" cy="30" r="11" fill="#fff" opacity=".85"/><path d="M0 60Q40 38 84 58T160 50V100H0Z" fill="#7aa391"/><path d="M0 76Q40 70 80 77T160 74V100H0Z" fill="#3f7f9c"/></svg>')}`;

export function CardExample() {
  return (
    <div style={{ maxWidth: 340 }}><Card title="Harbour Hotel" description="Bread and pastries, every weekday." media={<img src={PICTURE} alt="" style={{ width: "100%", display: "block" }} />} avatar={<Avatar name="Maya Chen" size="sm" />} meta="Maya Chen" status="Changed 2 hours ago" /></div>
  );
}
