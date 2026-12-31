// origin: siso build
// Public exports for isometric pieces, ready rooms, and the interactive company building view.

export { Building, type BuildingProps, type BuildingRoom } from './building.tsx'
export { Room, Piece, ROOM_VIEWBOX, type RoomProps, type PieceProps } from './room.tsx'
export { ROOMS, ROOM_IDS, type RoomDef, type RoomId, type RoomState, type Placement } from './rooms.ts'
export { buildPiece, PIECE_NAMES, type PieceName, type PieceOpt, type PieceOut, type PieceLayer } from './pieces.ts'
export { iso, sortIso, TW, TH, TZ, type Bounds, type IsoShape, type Pt, type Pt3, type Tone } from './iso.ts'
