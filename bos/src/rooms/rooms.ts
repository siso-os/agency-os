// origin: siso build
// Fourteen ready isometric department rooms built from the shared piece set.

import type { PieceName, PieceOpt } from './pieces.ts'

export type RoomState = 'busy' | 'quiet' | 'closed' | 'needs'
export type RoomId =
  | 'sales' | 'shop-floor' | 'warehouse' | 'workshop' | 'bookkeeping'
  | 'support-desk' | 'call-floor' | 'streaming-studio' | 'outreach'
  | 'marketing' | 'editing-suite' | 'training-room' | 'people-office' | 'owners-room'

export interface Placement { p: PieceName; x: number; y: number; z?: number; opt?: PieceOpt }
export interface RoomDef {
  id: RoomId
  label: string
  floor: 'floorWood' | 'floorTile' | 'floorConcrete' | 'floorCarpet'
  items: readonly Placement[]
  spots: readonly Placement[]
  flagAt: readonly [number, number, number]
}

const i = (p: PieceName, x: number, y: number, opt?: PieceOpt, z?: number): Placement => ({ p, x, y, opt, z })
const W: readonly Placement[] = [i('wallBackLeft', 0, 0), i('wallBackRight', 0, 0)]
const F: readonly [number, number, number] = [5.5, -0.08, 2.32]
const PL = (tone: 'a' | 'g' | 'p' = 'a') => ({ tone })
const mk = (id: RoomId, label: string, floor: RoomDef['floor'], items: readonly Placement[], spots: readonly Placement[]): RoomDef => ({ id, label, floor, items: [...W, ...items], spots, flagAt: F })

export const ROOMS: Record<RoomId, RoomDef> = {
  sales: mk('sales', 'Sales', 'floorWood', [
    i('wallScreen', 1, 0, { anim: 'rm-anim-pulse' }), i('whiteboard', 3.55, 0),
    i('rug', 1.6, 2.2, { w: 3.2, d: 2.3 }), i('deskOne', 0.9, 1.5), i('chair', 1.45, 2.58, PL()),
    i('deskOne', 3.2, 1.5), i('chair', 3.75, 2.58, PL()), i('lamp', 5.15, 0.7), i('plantTall', 0.35, 4.55), i('sofa', 2, 4.55, PL()),
  ], [i('personSit', 1.5, 2.52, PL()), i('personSit', 3.8, 2.52, PL('g')), i('personPoint', 3.9, 1.05, PL())]),
  'shop-floor': mk('shop-floor', 'Shop floor', 'floorTile', [
    i('shopWindow', 0.7, 0), i('door', 4.15, 0), i('rugRound', 2.4, 2.7, { w: 2.2, tone: 'g' }),
    i('clothesRail', 0.4, 2), i('displayTable', 2.4, 1.8), i('counterTill', 2.8, 4.2, { anim: 'rm-anim-pulse' }),
    i('plantTall', 5.05, 0.75), i('lamp', 0.45, 4.8), i('stool', 3.6, 3.55),
  ], [i('personStand', 3.55, 3.45, PL()), i('personStand', 2.1, 3, PL('g')), i('personStand', 1.1, 3.4, PL('p'))]),
  warehouse: mk('warehouse', 'Warehouse', 'floorConcrete', [
    i('door', 4.3, 0), i('shelfFull', 0.35, 0.35), i('shelfFull', 2.3, 0.35), i('shelfEmpty', 0.35, 2.4),
    i('pallet', 2.65, 2.1), i('parcels', 4.35, 1.55), i('trolley', 1.45, 3.7, { anim: 'rm-anim-glide' }), i('van', 3.25, 4.4), i('lamp', 5.2, 0.7),
  ], [i('personCarry', 0.75, 4.05, PL('g')), i('personStand', 3.85, 2.45, PL())]),
  workshop: mk('workshop', 'Workshop', 'floorConcrete', [
    i('window', 1.2, 0), i('calendarBoard', 3.8, 0), i('workbench', 0.9, 0.65), i('stool', 1.5, 1.9),
    i('shelfFull', 0.3, 2.9), i('crate', 2.45, 2.95), i('boxOpen', 3.6, 2.7), i('bicycle', 3.75, 4.45), i('bin', 4.95, 1.2), i('lamp', 5.1, 0.55),
  ], [i('personStand', 1.55, 1.75, PL('g')), i('personCarry', 2.95, 3.65, PL())]),
  bookkeeping: mk('bookkeeping', 'Bookkeeping', 'floorWood', [
    i('window', 1, 0), i('calendarBoard', 3.7, 0), i('rug', 1.4, 1.8, { w: 2.9, d: 2.4, tone: 'g' }),
    i('deskTwo', 1.1, 1.55), i('lampDesk', 1.22, 1.65, undefined, 0.72), i('chair', 1.85, 2.62, { tone: 'i' }),
    i('filingCabinet', 0.3, 3.55), i('safe', 4.35, 1.25), i('printer', 3.85, 3.55, { anim: 'rm-anim-slide' }), i('plant', 5, 4.5), i('lamp', 0.45, 0.55),
  ], [i('personSit', 1.9, 2.56, PL()), i('personStand', 3.25, 3.75, PL('p'))]),
  'support-desk': mk('support-desk', 'Support desk', 'floorCarpet', [
    i('wallScreen', 1.2, 0, { anim: 'rm-anim-pulse' }), i('whiteboard', 3.65, 0),
    i('deskOne', 0.9, 1.5), i('chair', 1.45, 2.58, PL()), i('deskOne', 3.2, 1.5), i('chair', 3.75, 2.58, PL()),
    i('headsetStand', 0.98, 1.65, undefined, 0.72), i('serverRack', 0.35, 3.6), i('coffeeMachine', 4.1, 3.9, { anim: 'rm-anim-steam' }),
    i('plant', 2.1, 4.6), i('lamp', 5.15, 0.65),
  ], [i('personSit', 1.5, 2.52, PL()), i('personSit', 3.8, 2.52, PL('p')), i('personStand', 3.45, 4, PL('g'))]),
  'call-floor': mk('call-floor', 'Call floor', 'floorCarpet', [
    i('wallScreen', 1.8, 0), i('phoneBooth', 0.3, 0.35, { anim: 'rm-anim-pulse' }),
    i('deskOne', 1.9, 1.35), i('chair', 2.45, 2.38, PL()), i('deskOne', 3.85, 1.35), i('chair', 4.4, 2.38, PL()),
    i('lowDivider', 1.8, 3.05, { w: 3.4, tone: 'a' }), i('deskOne', 1.9, 3.4), i('chair', 2.45, 4.42, PL()),
    i('headsetStand', 2, 3.55, undefined, 0.72), i('plant', 0.45, 4.6), i('lamp', 5.1, 3.85),
  ], [i('personSit', 2.5, 2.32, PL()), i('personSit', 4.45, 2.32, PL('g')), i('personSit', 2.5, 4.36, PL('p')), i('personStand', 1.1, 2.35, PL())]),
  'streaming-studio': mk('streaming-studio', 'Streaming studio', 'floorCarpet', [
    i('studioBackdrop', 0.75, 0.1), i('dressingTable', 3.85, 0.55), i('ringLight', 0.85, 2.2, { anim: 'rm-anim-pulse' }),
    i('cameraTripod', 2, 2.7, { anim: 'rm-anim-blink' }), i('microphone', 1.55, 1.65), i('deskTwo', 3.3, 3.3),
    i('chair', 4.05, 4.38, { tone: 'i' }), i('plant', 0.4, 4.6), i('stoolLow', 2.15, 1.35),
  ], [i('personStand', 1.95, 1.25, PL()), i('personSit', 4.1, 4.32, PL('g'))]),
  outreach: mk('outreach', 'Outreach', 'floorWood', [
    i('whiteboard', 1.1, 0), i('window', 3.6, 0), i('phoneBooth', 0.3, 0.4),
    i('deskOne', 1.9, 1.6), i('chair', 2.45, 2.62, PL()), i('deskOne', 3.8, 1.6), i('chair', 4.35, 2.62, PL()),
    i('coffeeMachine', 0.6, 3.85, { anim: 'rm-anim-steam' }), i('rugRound', 2.5, 3.7, { w: 1.9, tone: 'g' }),
    i('stoolLow', 2.95, 4.15), i('plantTall', 5, 4.1), i('lamp', 5.15, 0.65),
  ], [i('personSit', 2.5, 2.56, PL('g')), i('personSit', 4.4, 2.56, PL()), i('personStand', 1.85, 4.1, PL('p'))]),
  marketing: mk('marketing', 'Marketing', 'floorWood', [
    i('wallScreen', 0.85, 0, { anim: 'rm-anim-pulse' }), i('whiteboard', 3.45, 0),
    i('rug', 1.2, 1.7, { w: 3.5, d: 2.2 }), i('meetingTable', 1.55, 1.95), i('chair', 1.9, 3.32, PL()), i('chair', 3.05, 3.32, PL()),
    i('glassWall', 0.3, 4.3), i('cameraTripod', 4.65, 1.65), i('sofa', 3.15, 4.55, PL('g')), i('plant', 0.45, 1.5), i('lamp', 5.15, 0.65),
  ], [i('personSit', 1.95, 3.26, PL()), i('personSit', 3.1, 3.26, PL('g')), i('personPoint', 2.35, 1, PL('p'))]),
  'editing-suite': mk('editing-suite', 'Editing suite', 'floorCarpet', [
    i('wallScreen', 1.5, 0, { anim: 'rm-anim-pulse' }), i('serverRack', 0.3, 0.45), i('deskTwo', 1.6, 1.55),
    i('chair', 2.35, 2.68, { tone: 'i' }), i('headsetStand', 3.6, 1.75, undefined, 0.72), i('microphone', 4.2, 1.85),
    i('sofa', 1.1, 4.25, PL()), i('plantTall', 4.95, 0.75), i('lamp', 4.8, 3.8),
  ], [i('personSit', 2.4, 2.62, PL()), i('personStand', 3.85, 3.25, PL('g'))]),
  'training-room': mk('training-room', 'Training room', 'floorTile', [
    i('wallScreen', 1, 0, { anim: 'rm-anim-pulse' }), i('whiteboard', 3.55, 0),
    i('deskPlain', 1, 2, PL('p')), i('chair', 1.45, 2.98, PL()), i('deskPlain', 3.2, 2, PL('p')), i('chair', 3.65, 2.98, PL()),
    i('deskPlain', 1, 3.85, PL('p')), i('chair', 1.45, 4.78, PL()), i('plant', 4.95, 4.4), i('lamp', 5.1, 0.65),
  ], [i('personPoint', 1.9, 1, PL()), i('personSit', 1.5, 2.92, PL('g')), i('personSit', 3.7, 2.92, PL('p')), i('personSit', 1.5, 4.72, PL())]),
  'people-office': mk('people-office', 'People office', 'floorWood', [
    i('window', 1, 0), i('door', 4.35, 0), i('kitchen', 0.45, 0.35), i('coffeeMachine', 2.95, 0.55, { anim: 'rm-anim-steam' }),
    i('rugRound', 2, 2.4, { w: 2.4, tone: 'g' }), i('sofa', 1.35, 2.75, PL()), i('chairLounge', 3.75, 2.65, PL('g')),
    i('plantBed', 0.55, 4.75, { w: 2.1 }), i('plantTall', 4.95, 4.25), i('lamp', 4.95, 1.5),
  ], [i('personStand', 1.8, 1.5, PL('g')), i('personSit', 2, 3, PL()), i('personStand', 3.55, 4.05, PL('p'))]),
  'owners-room': mk('owners-room', "Owner's room", 'floorWood', [
    i('window', 0.9, 0), i('wallScreen', 3.25, 0, { anim: 'rm-anim-pulse' }), i('rug', 1.1, 1.5, { w: 3.8, d: 2.8, tone: 'g' }),
    i('deskTwo', 1.6, 1.5), i('lampDesk', 1.72, 1.65, undefined, 0.72), i('chair', 2.35, 2.62, { tone: 'i' }),
    i('safe', 0.35, 3.4), i('sofa', 2.85, 4.3, PL('g')), i('chairLounge', 1.55, 4.25, PL()), i('plantTall', 5.05, 0.65), i('lamp', 5.1, 3.65),
  ], [i('personSit', 2.4, 2.56, PL()), i('personStand', 4.1, 2.3, PL('g'))]),
}

export const ROOM_IDS = Object.keys(ROOMS) as RoomId[]
