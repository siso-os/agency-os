// origin: siso build. Only the two hours being mixed and the land mask need to be fetched.
export const WORLD_NAMES = ['city', 'forest', 'street', 'hills', 'sea'] as const
export type WorldName = (typeof WORLD_NAMES)[number]
export const WORLD_HOURS = ['predawn', 'sunrise', 'morning', 'noon', 'afternoon', 'sunset', 'dusk', 'night'] as const
export type WorldHour = (typeof WORLD_HOURS)[number]
export type WorldSheets = Readonly<Record<WorldHour | 'land', string>>

export const WORLD_FILES: Readonly<Record<WorldName, WorldSheets>> = {
  city: {
    predawn: new URL('./worlds/city/predawn.webp', import.meta.url).href,
    sunrise: new URL('./worlds/city/sunrise.webp', import.meta.url).href,
    morning: new URL('./worlds/city/morning.webp', import.meta.url).href,
    noon: new URL('./worlds/city/noon.webp', import.meta.url).href,
    afternoon: new URL('./worlds/city/afternoon.webp', import.meta.url).href,
    sunset: new URL('./worlds/city/sunset.webp', import.meta.url).href,
    dusk: new URL('./worlds/city/dusk.webp', import.meta.url).href,
    night: new URL('./worlds/city/night.webp', import.meta.url).href,
    land: new URL('./worlds/city/land.webp', import.meta.url).href,
  },
  forest: {
    predawn: new URL('./worlds/forest/predawn.webp', import.meta.url).href,
    sunrise: new URL('./worlds/forest/sunrise.webp', import.meta.url).href,
    morning: new URL('./worlds/forest/morning.webp', import.meta.url).href,
    noon: new URL('./worlds/forest/noon.webp', import.meta.url).href,
    afternoon: new URL('./worlds/forest/afternoon.webp', import.meta.url).href,
    sunset: new URL('./worlds/forest/sunset.webp', import.meta.url).href,
    dusk: new URL('./worlds/forest/dusk.webp', import.meta.url).href,
    night: new URL('./worlds/forest/night.webp', import.meta.url).href,
    land: new URL('./worlds/forest/land.webp', import.meta.url).href,
  },
  street: {
    predawn: new URL('./worlds/street/predawn.webp', import.meta.url).href,
    sunrise: new URL('./worlds/street/sunrise.webp', import.meta.url).href,
    morning: new URL('./worlds/street/morning.webp', import.meta.url).href,
    noon: new URL('./worlds/street/noon.webp', import.meta.url).href,
    afternoon: new URL('./worlds/street/afternoon.webp', import.meta.url).href,
    sunset: new URL('./worlds/street/sunset.webp', import.meta.url).href,
    dusk: new URL('./worlds/street/dusk.webp', import.meta.url).href,
    night: new URL('./worlds/street/night.webp', import.meta.url).href,
    land: new URL('./worlds/street/land.webp', import.meta.url).href,
  },
  hills: {
    predawn: new URL('./worlds/hills/predawn.webp', import.meta.url).href,
    sunrise: new URL('./worlds/hills/sunrise.webp', import.meta.url).href,
    morning: new URL('./worlds/hills/morning.webp', import.meta.url).href,
    noon: new URL('./worlds/hills/noon.webp', import.meta.url).href,
    afternoon: new URL('./worlds/hills/afternoon.webp', import.meta.url).href,
    sunset: new URL('./worlds/hills/sunset.webp', import.meta.url).href,
    dusk: new URL('./worlds/hills/dusk.webp', import.meta.url).href,
    night: new URL('./worlds/hills/night.webp', import.meta.url).href,
    land: new URL('./worlds/hills/land.webp', import.meta.url).href,
  },
  sea: {
    predawn: new URL('./worlds/sea/predawn.webp', import.meta.url).href,
    sunrise: new URL('./worlds/sea/sunrise.webp', import.meta.url).href,
    morning: new URL('./worlds/sea/morning.webp', import.meta.url).href,
    noon: new URL('./worlds/sea/noon.webp', import.meta.url).href,
    afternoon: new URL('./worlds/sea/afternoon.webp', import.meta.url).href,
    sunset: new URL('./worlds/sea/sunset.webp', import.meta.url).href,
    dusk: new URL('./worlds/sea/dusk.webp', import.meta.url).href,
    night: new URL('./worlds/sea/night.webp', import.meta.url).href,
    land: new URL('./worlds/sea/land.webp', import.meta.url).href,
  },
}

/** Coordinates are fractions of the frame from the upper left. Only open water has a shore. */
export const WORLD_FACTS: Readonly<Record<WorldName, { en: string; vi: string; ridge: number; shore?: number; near: number; /** The lantern of a lighthouse. */ beam?: readonly [number, number]; /** The part to show where not all of it fits: how far along on a phone, how far down on a wide screen. */ eye?: { along?: number; down?: number } }>> = {
  city: { en: 'City by the water', vi: 'Thành phố bên sông', ridge: .61, shore: .715, near: .88 },
  forest: { en: 'Forest', vi: 'Rừng', ridge: .57, near: .74, eye: { along: .68 } },
  street: { en: 'Workshop street', vi: 'Phố thợ', ridge: .6, near: .66, eye: { down: .8 } },
  hills: { en: 'Terraced hills', vi: 'Ruộng bậc thang', ridge: .585, near: .82 },
  sea: { en: 'Open sea', vi: 'Biển', ridge: .704, shore: .708, near: .83, beam: [.8595, .533] },
}

/** Optional full-frame RGBA light layer. Fade in at dusk and out at dawn. */
export const WORLD_LAMPS: Readonly<Partial<Record<WorldName, string>>> = {
  city: new URL('./worlds/lamps/city.webp', import.meta.url).href,
  street: new URL('./worlds/lamps/street.webp', import.meta.url).href,
  hills: new URL('./worlds/lamps/hills.webp', import.meta.url).href,
  sea: new URL('./worlds/lamps/sea.webp', import.meta.url).href,
}
