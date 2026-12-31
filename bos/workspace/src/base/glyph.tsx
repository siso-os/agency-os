// origin: siso build. The little drawing a page, a table or a room goes by: one of ours, in a colour. Kept as "Rocket" or "Rocket:info".
import { Clapperboard, MessagesSquare, Contact, ChartNoAxesCombined, Anchor, Armchair, Award, BadgeCheck, Banknote, BarChart3, Bed, Bell, BellRing, Bike, BookOpen, Bookmark, Bot, Box, Briefcase, Building2, Bus, Calculator, CalendarCheck, CalendarClock, CalendarDays, Camera, Car, ChartPie, ChefHat, ClipboardCheck, ClipboardList, Clock, Code, Coffee, Coins, Compass, Crown, Droplet, Dumbbell, Eye, FileText, Film, Flag, Flame, FlaskConical, Folder, Gem, Gift, Globe, GraduationCap, Hammer, Handshake, HardHat, Headphones, Heart, HeartPulse, Home, IdCard, Image, Inbox, Key, Landmark, Layers, Leaf, Lightbulb, ListChecks, ListTodo, Lock, Mail, Map, Megaphone, MessageCircle, Moon, Music, Newspaper, Package, PackageCheck, Paintbrush, Palette, PartyPopper, PawPrint, Pencil, Phone, Pill, Plane, Printer, Receipt, Rocket, Route, Scale, Scissors, Settings, ShieldCheck, Ship, Shirt, ShoppingBag, Shovel, Smile, Sparkles, SprayCan, Sprout, Star, Stethoscope, Store, Sun, Sunrise, Table2, Tag, Target, Tent, Ticket, TreePine, TriangleAlert, Trophy, Truck, Undo2, UserPlus, Users, Utensils, Video, Wallet, Warehouse, Wine, Wrench, Zap } from 'lucide-react'
import type { ComponentType, CSSProperties, SVGProps } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import type { GlyphName } from './glyph-names.ts'
import type { Tone } from './model.ts'

const DRAWN: Record<GlyphName, ComponentType<SVGProps<SVGSVGElement>>> = { FileText, BookOpen, Bookmark, ClipboardList, ListTodo, Table2, Folder, Layers, Inbox, Mail, MessageCircle, Phone, Megaphone, Bell, Users, Handshake, Smile, Heart, Crown, Trophy, Star, Flag, Target, Rocket, Zap, Sparkles, Lightbulb, Bot, Code, FlaskConical, Compass, Map, Globe, Plane, Truck, Home, Building2, Store, Landmark, Briefcase, Wallet, Banknote, Receipt, Calculator, BarChart3, ChartPie, Scale, ShieldCheck, Lock, Key, BadgeCheck, Settings, Wrench, Hammer, Paintbrush, Palette, Image, Camera, Film, Video, Music, Headphones, Newspaper, GraduationCap, CalendarDays, Clock, Sun, Moon, Droplet, Leaf, Sprout, Coffee, Utensils, Gift, Gem, ShoppingBag, Package, Box, Tag, Ticket, Bike, Car, Bus, Ship, Anchor, Warehouse, HardHat, Scissors, Shirt, Dumbbell, PawPrint, Stethoscope, Pill, HeartPulse, Bed, Tent, TreePine, Flame, Pencil, IdCard, Route, TriangleAlert, PartyPopper, Undo2, PackageCheck, Coins, Award, CalendarCheck, CalendarClock, Printer, Eye, ChefHat, ListChecks, ClipboardCheck, UserPlus, BellRing, Shovel, Wine, Armchair, SprayCan, Sunrise, Clapperboard, MessagesSquare, Contact, ChartNoAxesCombined }
export const GLYPHS: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = DRAWN
import { TONES } from './glyph-names.ts'
export { TONES }
export const TONE: Record<Tone, CSSProperties> = Object.fromEntries(TONES.map((tone) => [tone, tone === 'neutral' ? { '--c': 'var(--sys-ink-muted)', '--ct': 'var(--sys-surface-sunken)', '--ci': 'var(--sys-ink)' } : { '--c': `var(--sys-${tone})`, '--ct': `var(--sys-${tone}-tint)`, '--ci': `var(--sys-${tone}-ink)` }])) as unknown as Record<Tone, CSSProperties>
export const readGlyph = (icon: string | undefined, or = 'FileText'): { name: string; tone: Tone } => { const [name = or, tone] = (icon || or).split(':'); return { name: name in GLYPHS ? name : or, tone: TONES.includes(tone as Tone) ? (tone as Tone) : 'neutral' } }
/** `tile` stands it on a tinted square; without it the drawing alone, in its colour. */
export function Glyph({ icon, or, size = 16, tile, className }: { icon?: string; or?: string; size?: number; tile?: boolean; className?: string }) {
  const { name, tone } = readGlyph(icon, or), Drawing = GLYPHS[name]!
  return <span className={['ws-glyph', className].filter(Boolean).join(' ')} data-tile={tile || undefined} style={{ ...TONE[tone], '--g': `${size}px` } as CSSProperties} aria-hidden="true"><Drawing /></span>
}
const lines: Record<string, string> = {}
/** Its lines alone, as the address of a picture: for what is drawn outside the page. */
export function glyphPicture(icon: string): string {
  const { name } = readGlyph(icon), had = lines[name]
  if (had) return had
  const Drawing = GLYPHS[name]!, at = document.createElement('div'), root = createRoot(at)
  flushSync(() => root.render(<Drawing width={256} height={256} color="#000" />))
  // On the page a line is as thick at any size; in a picture it grows with the drawing.
  for (const one of at.querySelectorAll('[vector-effect]')) { one.removeAttribute('vector-effect'); one.setAttribute('stroke-width', '2') }
  const made = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(at.firstElementChild!))}`
  root.unmount(); return (lines[name] = made)
}
