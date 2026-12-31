// The icon set: 360 marks drawn for one system, one 1.5 px line at every size, the body filled in on the place you are.
// The names are lucide's, so a host can point 'lucide-react' here (one alias in vite and tsconfig) and every screen changes
// at once. A name nobody has drawn fails the type check. How to draw one: ./README.md.
export * from './arrows.ts'
export * from './actions.ts'
export * from './states.ts'
export * from './people.ts'
export * from './goods.ts'
export * from './money.ts'
export * from './papers.ts'
export * from './media.ts'
export * from './places.ts'
export * from './shop.ts'
export * from './trades.ts'
// The type names the screens already import.
export type { Icon, Icon as LucideIcon, IconProps, IconProps as LucideProps } from './draw.tsx'
