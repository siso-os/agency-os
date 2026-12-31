// origin: siso build
// Miniature die-struck prize icons (24x24) for QuestBar stops: coin, gem, chest, medal, star, crown.
import type { PrizeKind, RelPart } from './types.ts'

export const PRIZES: Record<PrizeKind, readonly RelPart[]> = {
  coin: [
    { t: 'deep', d: 'M12 3.5A9 9 0 1 0 12.1 3.5Z' },
    { t: 'main', d: 'M12 2.5A9 9 0 1 0 12.1 2.5Z' },
    { t: 'soft', d: 'M12 5.2A6.3 6.3 0 1 0 12.1 5.2Z' },
    { t: 'accent', d: 'M12 7.5L13.1 10L15.8 10.4L13.8 12.2L14.3 14.9L12 13.6L9.7 14.9L10.2 12.2L8.2 10.4L10.9 10Z' },
  ],
  gem: [
    { t: 'deep', d: 'M7 5H17L21.5 10.5L12 21.5L2.5 10.5Z' },
    { t: 'main', d: 'M7 4H17L21 9.5L12 20L3 9.5Z' },
    { t: 'accent', d: 'M7 4H12L9 9.5H3Z' },
    { t: 'soft', d: 'M17 4H12L15 9.5H21Z' },
    { t: 'soft', d: 'M9 9.5H15L12 20Z' },
  ],
  chest: [
    { t: 'deep', d: 'M3.5 10H20.5V19A2 2 0 0 1 18.5 21H5.5A2 2 0 0 1 3.5 19Z' },
    { t: 'main', d: 'M4 9H20V17.5A2 2 0 0 1 18 19.5H6A2 2 0 0 1 4 17.5Z' },
    { t: 'soft', d: 'M4 9C4 5.5 6.5 4.5 9.5 4.5H14.5C17.5 4.5 20 5.5 20 9Z' },
    { t: 'line-deep', d: 'M3.5 10H20.5', w: 1.6 },
    { t: 'accent', d: 'M10.2 9H13.8V13.5A1.8 1.8 0 0 1 10.2 13.5Z' },
  ],
  medal: [
    { t: 'soft', d: 'M7.5 2.5H11.5L12.5 8.5H9.5ZM16.5 2.5H12.5L11.5 8.5H14.5Z' },
    { t: 'deep', d: 'M12 8.5A6.8 6.8 0 1 0 12.1 8.5Z' },
    { t: 'main', d: 'M12 7.5A6.8 6.8 0 1 0 12.1 7.5Z' },
    { t: 'accent', d: 'M12 10.8L13 13L15.4 13.3L13.6 15L14.1 17.4L12 16.2L9.9 17.4L10.4 15L8.6 13.3L11 13Z' },
  ],
  star: [
    { t: 'deep', d: 'M12 3L14.8 8.7L21 9.5L16.5 13.8L17.6 20L12 17L6.4 20L7.5 13.8L3 9.5L9.2 8.7Z' },
    { t: 'main', d: 'M12 2L14.8 7.7L21 8.5L16.5 12.8L17.6 19L12 16L6.4 19L7.5 12.8L3 8.5L9.2 7.7Z' },
    { t: 'accent', d: 'M12 2L14.8 7.7L12 11L9.2 7.7Z' },
  ],
  crown: [
    { t: 'deep', d: 'M3 7.5L7.5 12L12 5.5L16.5 12L21 7.5L19.2 18.5H4.8Z' },
    { t: 'main', d: 'M3 6.5L7.5 11L12 4.5L16.5 11L21 6.5L19.2 17H4.8Z' },
    { t: 'accent', d: 'M4.5 17H19.5V19.5A1 1 0 0 1 18.5 20.5H5.5A1 1 0 0 1 4.5 19.5Z' },
    { t: 'accent', d: 'M12 11.8L13.2 13.8L12 15.8L10.8 13.8Z' },
  ],
}
