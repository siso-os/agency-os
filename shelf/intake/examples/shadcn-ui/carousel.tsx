"use client";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "../ui/carousel";

const rooms = [["Harbour room", "Seats 12, sea view"], ["The loft", "Seats 24, projector"], ["Garden table", "Seats 8, outdoors"], ["Cellar", "Seats 40, bar"]] as const;

export function CarouselExample() {
  return <div className="px-14"><Carousel opts={{ align: "start" }}><CarouselContent>{rooms.map(([name, says]) => (<CarouselItem key={name} className="basis-1/2"><div className="rounded-xl border bg-card p-5"><p className="font-semibold">{name}</p><p className="mt-1 text-sm text-muted-foreground">{says}</p></div></CarouselItem>))}</CarouselContent><CarouselPrevious /><CarouselNext /></Carousel></div>;
}
