"use client";
import { ImageCompare } from "../arc/image-compare/image-compare";

/** A picture drawn here, so the example needs no file. Give it the address of yours. */
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 160 100"><rect width="160" height="100" fill="#f6d7b8"/><circle cx="118" cy="30" r="11" fill="#fff" opacity=".85"/><path d="M0 60Q40 38 84 58T160 50V100H0Z" fill="#7aa391"/><path d="M0 76Q40 70 80 77T160 74V100H0Z" fill="#3f7f9c"/></svg>')}`;

export function ImageCompareExample() {
  return (
    <ImageCompare before={<img src={PICTURE} alt="The shop front before" style={{ filter: "grayscale(1)" }} />} after={<img src={PICTURE} alt="The shop front now" />} aspectRatio="16 / 10" />
  );
}
