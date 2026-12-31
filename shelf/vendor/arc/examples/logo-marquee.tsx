"use client";
import { LogoMarquee } from "../arc/blocks/logo-marquee/logo-marquee";

const mark = (shape: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${shape}</svg>`)}`;
const brands = [["Harbour Hotel", '<path d="M3 21V9l9-6 9 6v12h-6v-6H9v6z"/>'], ["Net Loft", '<path d="M4 4l16 16M20 4L4 20M12 2v20M2 12h20" stroke="#000" stroke-width="2.4"/>'], ["Quay School", '<path d="M12 3l10 6-10 6L2 9zM6 13v5l6 3 6-3v-5l-6 3.500z"/>'], ["Old Mill", '<circle cx="12" cy="12" r="3"/><path d="M12 2l2 7h-4zM12 22l-2-7h4zM2 12l7-2v4zM22 12l-7 2v-4z"/>'], ["Kestrel Park", '<path d="M12 2l6 9h-4l5 7h-6v4h-2v-4H5l5-7H6z"/>']].map(([name = "", shape = ""]) => ({ name, icon: mark(shape) }));

export function LogoMarqueeExample() {
  return <LogoMarquee title="Who we bake for" description="Hotels, schools and one very good net loft." brands={brands} tone="mono" />;
}
