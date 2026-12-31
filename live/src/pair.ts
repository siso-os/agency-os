// origin: siso build. Active-standby dual-relay failover guaranteeing at most one publisher per destination.

export const PORT_REFUSED_TIMEOUT_MS = 6_000
export const HUNG_TIMEOUT_MS = 10_000

export type RelayId = 'a' | 'b'
export type RelayStatus = 'up' | 'refused' | 'hung' | 'down'

export interface RelayMember {
  id: RelayId
  status: RelayStatus
  lastHeartbeatAt: number
}

export interface RelayPairState {
  active: RelayId | null
  term: number
  members: Record<RelayId, RelayMember>
  lastSwitchAt: number
  switchReason?: string
}

export function createRelayPair(now: number, initial: RelayId = 'a'): RelayPairState {
  return {
    active: initial,
    term: 1,
    lastSwitchAt: now,
    members: {
      a: { id: 'a', status: 'up', lastHeartbeatAt: now },
      b: { id: 'b', status: 'up', lastHeartbeatAt: now },
    },
  }
}

export function recordHeartbeat(state: RelayPairState, id: RelayId, at: number): RelayPairState {
  return {
    ...state,
    members: {
      ...state.members,
      [id]: { id, status: 'up', lastHeartbeatAt: at },
    },
  }
}

export function markRelayStatus(state: RelayPairState, id: RelayId, status: RelayStatus, at: number): RelayPairState {
  const next: RelayPairState = {
    ...state,
    members: {
      ...state.members,
      [id]: { ...state.members[id], status },
    },
  }
  return reconcileRelayPair(next, at)
}

/** Reconcile active/standby ownership: at most one relay owns the destination, with monotonic fencing term. */
export function reconcileRelayPair(state: RelayPairState, now: number): RelayPairState {
  const isHealthy = (id: RelayId): boolean => {
    const m = state.members[id]
    if (m.status === 'down' || m.status === 'refused') return false
    const age = Math.max(0, now - m.lastHeartbeatAt)
    if (m.status === 'hung') return age < PORT_REFUSED_TIMEOUT_MS
    return age < HUNG_TIMEOUT_MS
  }

  const active = state.active
  if (active && isHealthy(active)) {
    return state
  }

  const activeMember = active ? state.members[active] : null
  const activeTimedOut = !activeMember
    || activeMember.status === 'down'
    || (activeMember.status === 'refused' && now - activeMember.lastHeartbeatAt >= PORT_REFUSED_TIMEOUT_MS)
    || (now - activeMember.lastHeartbeatAt >= HUNG_TIMEOUT_MS)

  if (!activeTimedOut && active && activeMember.status !== 'refused') {
    return state
  }

  const candidate: RelayId | null = active === 'a'
    ? (isHealthy('b') ? 'b' : null)
    : active === 'b'
      ? (isHealthy('a') ? 'a' : null)
      : (isHealthy('a') ? 'a' : isHealthy('b') ? 'b' : null)

  if (candidate === active) return state

  const reason = activeMember?.status === 'refused'
    ? 'port-refused'
    : activeMember && now - activeMember.lastHeartbeatAt >= HUNG_TIMEOUT_MS
      ? 'hung-heartbeat'
      : 'active-down'

  return {
    ...state,
    active: candidate,
    term: state.term + 1,
    lastSwitchAt: now,
    switchReason: reason,
  }
}

/** Invariant check: returns the count of active publishers (must always be 0 or 1). */
export function activePublisherCount(state: RelayPairState): 0 | 1 {
  return state.active === 'a' || state.active === 'b' ? 1 : 0
}
