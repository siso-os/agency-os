// origin: siso build
// Interactive building layout setting 1 to 14 isometric rooms with real-text plates and keyboard navigation.

import type { CSSProperties, ReactElement } from 'react'
import { Room } from './room.tsx'
import type { RoomId, RoomState } from './rooms.ts'
import './rooms.css'

export interface BuildingRoom {
  id: string
  name: string
  room: RoomId
  people?: number
  state: RoomState
  figure?: string
  says?: string
}

export interface BuildingProps {
  rooms: readonly BuildingRoom[]
  onOpen?: (room: BuildingRoom) => void
  label?: string
  className?: string
}

const STATE_WORD: Record<RoomState, string> = {
  busy: 'Busy',
  quiet: 'Quiet',
  closed: 'Closed',
  needs: 'Needs somebody',
}

function colsFor(count: number): number {
  if (count <= 1) return 1
  if (count === 2 || count === 4) return 2
  if (count === 3 || count === 5 || count === 6 || count === 9) return 3
  if (count <= 12) return 4
  return 5
}

/** Arranges 1 to 14 rooms into one company building that fills its width, collapsing to two columns on phones. */
export function Building({ rooms, onOpen, label = 'Company building', className }: BuildingProps): ReactElement {
  const shown = rooms.slice(0, 14)
  const cols = colsFor(shown.length)

  return (
    <div
      className={className ? `rm-building ${className}` : 'rm-building'}
      data-count={shown.length}
      style={{ '--rm-cols': cols } as CSSProperties}
      role="group"
      aria-label={label}
    >
      {shown.map((item) => {
        const desc = [item.name, STATE_WORD[item.state], item.figure, item.says].filter(Boolean).join(', ')
        return (
          <button
            key={item.id}
            type="button"
            className="rm-tile"
            data-state={item.state}
            aria-label={desc}
            onClick={onOpen ? () => onOpen(item) : undefined}
          >
            <span className="rm-stage" aria-hidden="true">
              <Room room={item.room} people={item.people ?? 2} state={item.state} />
            </span>
            <span className="rm-plate" data-long={`${item.name}${item.figure ?? ''}`.length > 13 ? '' : undefined}>
              <span className="rm-dot" aria-hidden="true" />
              <span className="rm-name">{item.name}</span>
              <span className="rm-fig">{item.figure}</span>
              {item.says ? <span className="rm-says">{item.says}</span> : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}
