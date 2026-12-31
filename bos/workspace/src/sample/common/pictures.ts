// origin: siso build. The product pictures of the made-up company Common: white squares, 320, 800 and 1400 wide.
/** One of them by its name; nothing where they lie nowhere. */
export type PictureOf = (id: string, size?: 320 | 800 | 1400) => string
/** `at` is said by whoever opens the sample: a copy of the kit has no such place, and shows Common without them. */
export const picturesAt = (at: string): PictureOf => (id, size = 800) => (at ? `${at}/${id}-${size}.webp` : '')
/** Picks another width (320, 800 or 1400) for a sized picture URL through `picturesAt`. */
export const pictureAtSize = (url: string | undefined, size: 320 | 800 | 1400): string | undefined => {
  if (!url) return url
  const hit = /^(.*)\/([^/]+)-(320|800|1400)\.webp$/.exec(url)
  return hit ? picturesAt(hit[1]!)(hit[2]!, size) : url
}

export const COMMON_PIC_IDS = [
  'shop-espresso', 'shop-flat', 'shop-latte', 'shop-filter', 'shop-tea', 'shop-choc',
  'shop-lemonade', 'shop-iced', 'shop-apple', 'shop-water',
  'shop-croissant', 'shop-bun', 'shop-sour', 'shop-cookie', 'shop-banana',
  'shop-soup', 'shop-toastie', 'shop-salad', 'shop-quiche',
  'shop-beans', 'shop-granola', 'shop-mug', 'shop-tote', 'shop-card',
  'coffee', 'sensor', 'paper', 'tape',
] as const
