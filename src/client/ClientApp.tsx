import { useCallback, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { DebugPanel } from '../net/DebugPanel'
import { createClientTransport } from '../net/connect'
import type { ClientHandlers } from '../net/transport'
import { isValidRoomCode, normalizeRoomCode } from '../shared/roomCode'
import { useArming } from '../shared/useArming'
import { MuteButton } from '../sound/MuteButton'
import { PlayerFlow } from './PlayerFlow'
import { forgetRoom, loadIdentity } from './identity'

/** Phone entry point, reached by scanning the host's QR code. */
export function ClientApp() {
  const { code } = useParams<{ code: string }>()
  const navigate = useNavigate()
  const roomCode = code ? normalizeRoomCode(code) : ''

  // Loaded once: a remount must not mint a new identity, or the player loses
  // their seat on every reconnect.
  const identity = useMemo(() => loadIdentity(), [])

  // Stable, so the player UI does not tear down its connection on every render.
  const connect = useCallback(
    (handlers: ClientHandlers) => createClientTransport(roomCode, handlers),
    [roomCode],
  )

  // Unmounting closes the connection, which is what tells the host.
  const leave = useCallback(() => {
    forgetRoom()
    navigate('/', { replace: true })
  }, [navigate])

  if (!isValidRoomCode(roomCode)) {
    return (
      <div className="screen screen--center">
        <h1 className="brand">
          Ice<em>Breakers</em>
        </h1>
        <p className="error">
          {roomCode ? `"${roomCode}" is not a valid room code.` : 'No room code in that link.'}
        </p>
        <p className="muted">Scan the QR code on the host screen.</p>
        <button className="btn" onClick={leave}>
          Back to the start
        </button>
        <DebugPanel />
      </div>
    )
  }

  return (
    <>
      <PlayerFlow connect={connect} identity={identity} roomCode={roomCode} onLeave={leave} />
      <Leave onLeave={leave} />
      <MuteButton />
      <DebugPanel />
    </>
  )
}

/** The host's "New game" button, for a player. Two taps, for the same reason. */
function Leave({ onLeave }: { onLeave(): void }) {
  const { armed, press } = useArming(onLeave)

  return (
    <button
      type="button"
      className={`newgame${armed ? ' newgame--armed' : ''}`}
      aria-label={armed ? 'Confirm leaving the room' : 'Leave the room'}
      onClick={press}
    >
      {armed ? 'Leave game?' : 'Leave'}
    </button>
  )
}
