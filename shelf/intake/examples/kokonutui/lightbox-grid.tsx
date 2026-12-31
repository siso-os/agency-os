"use client";
import LightboxGrid from "../kokonutui/lightbox-grid";

/** Six pictures drawn here, so the example needs no files. Give it the addresses of yours, with their sizes. */
const picture = (sky: string, sea: string, hill: string, i: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice"><rect width="160" height="100" fill="${sky}"/><circle cx="${28 + i * 19}" cy="${26 + (i % 3) * 7}" r="11" fill="#fff" opacity=".8"/><path d="M0 ${62 - i * 2} Q40 ${36 + i * 3} 84 60 T160 ${50 + i}V100H0Z" fill="${hill}"/><path d="M0 76 Q40 70 80 77 T160 74V100H0Z" fill="${sea}"/></svg>`)}`;
const images = [["Morning over the harbour", "#f6d7b8", "#3f7f9c", "#7aa391"], ["The far hills", "#cfe3ee", "#4a7f8e", "#6f8f7b"], ["Dusk", "#e9b7a4", "#4d5a86", "#75608a"], ["Clear and cold", "#bcd9ec", "#2f6f93", "#8fb0bf"], ["After the rain", "#d9dfd3", "#5b8478", "#8aa06f"], ["Last light", "#f3c98b", "#87506a", "#a96f5a"]]
  .map(([alt = "", sky = "", sea = "", hill = ""], i) => ({ alt, src: picture(sky, sea, hill, i), width: 1600, height: 1000 }));

export function LightboxGridExample() {
  return <LightboxGrid images={images} />;
}
