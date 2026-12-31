"use client";
import { Carousel } from "../arc/carousel/carousel";

/** A picture drawn here, so the example needs no file. Give it the address of yours. */
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 160 100"><rect width="160" height="100" fill="#f6d7b8"/><circle cx="118" cy="30" r="11" fill="#fff" opacity=".85"/><path d="M0 60Q40 38 84 58T160 50V100H0Z" fill="#7aa391"/><path d="M0 76Q40 70 80 77T160 74V100H0Z" fill="#3f7f9c"/></svg>')}`;

export function CarouselExample() {
  return (
    <Carousel label="The shop">{["The counter", "The oven", "The harbour side"].map((name) => <img key={name} src={PICTURE} alt={name} />)}</Carousel>
  );
}
