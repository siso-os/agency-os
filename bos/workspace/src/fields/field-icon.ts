// origin: siso build. The drawing of each kind of field.
import { AlignLeft, Banknote, CalendarDays, CircleDot, Hash, Link2, Mail, Paperclip, Percent, Phone, Image as Picture, Sigma, SquareCheck, Star, Tags, Timer, Type, UserRound, Waypoints } from 'lucide-react'
import type { FieldType } from '../base/model.ts'

export const FIELD_ICON: Record<FieldType, typeof Type> = { text: Type, long: AlignLeft, number: Hash, money: Banknote, percent: Percent, date: CalendarDays, choice: CircleDot, choices: Tags, person: UserRound, check: SquareCheck, link: Waypoints, url: Link2, email: Mail, phone: Phone, rating: Star, picture: Picture, file: Paperclip, sum: Sigma, live: Timer }
