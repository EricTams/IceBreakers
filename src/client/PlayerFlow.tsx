import { useEffect, useState } from 'react'

import type { ConnectFn } from '../net/transport'
import { AvatarImage } from '../shared/AvatarImage'
import { PlayerBadge } from '../shared/PlayerBadge'
import { AVATARS, freeAvatar, startingAvatar } from '../shared/avatars'
import { MAX_NAME_LENGTH, MIN_PLAYERS_TO_START, sanitizeName } from '../shared/gameState'
import { GameScreen } from '../screens/GameScreen'
import { GameSounds } from '../sound/GameSounds'
import { type Identity, shouldRejoinSilently } from './identity'
import { type ClientRoom, useClientRoom } from './useClientRoom'

/**
 * How long to be cut off before saying the room may be gone. Longer than the
 * blip of a phone unlocking, which mends itself before anyone needs telling.
 */
const UNREACHABLE_AFTER_MS = 4000

interface Props {
  identity: Identity
  /** Shown on the join form so a player can confirm they scanned the right code. */
  roomCode: string
  /** Absent for the player on the host device, whose room cannot go missing. */
  onLeave?(): void
}

export function PlayerFlow({ connect, ...props }: Props & { connect: ConnectFn }) {
  const room = useClientRoom(connect, props.identity, props.roomCode)
  const cutOff = room.status === 'connecting' || room.status === 'reconnecting'

  return (
    <>
      <PlayerScreens room={room} {...props} />
      {room.view && <GameSounds view={room.view} clockOffset={room.clockOffset} />}
      {props.onLeave && cutOff && (
        <Unreachable roomCode={props.roomCode} onLeave={props.onLeave} />
      )}
    </>
  )
}

/**
 * The way out of a room that is not answering. The phone goes on retrying
 * underneath, because the host may only be reloading, but it cannot tell that
 * from a room that is over, so the choice is the player's.
 */
function Unreachable({ roomCode, onLeave }: { roomCode: string; onLeave(): void }) {
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setShown(true), UNREACHABLE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  if (!shown) return null
  return (
    <div className="card stack unreachable" role="status">
      <strong>Can’t reach room {roomCode}</strong>
      <span className="muted">The host may have closed it. Still trying…</span>
      <button type="button" className="btn btn--wide" onClick={onLeave}>
        Leave room
      </button>
    </div>
  )
}

function PlayerScreens({ room, identity, roomCode, onLeave }: Props & { room: ClientRoom }) {
  const [name, setName] = useState(identity.name)
  const [avatarId, setAvatarId] = useState(() => startingAvatar(identity.avatarId))
  const [submitted, setSubmitted] = useState(false)
  /** Whether that icon was this player's choice, so losing it needs saying. */
  const [chose, setChose] = useState(avatarId === identity.avatarId)
  const [bumped, setBumped] = useState(false)

  /*
   * Someone who has played before, arriving somewhere they have not: offer
   * them who they were rather than a blank form, but ask rather than assume.
   * A phone gets handed around, and the person holding it at this party need
   * not be the one who held it at the last.
   *
   * Returning to the same room never reaches this — the hook has already sent
   * them back to their seat, which is the whole point of remembering.
   */
  const returning = Boolean(identity.name) && !shouldRejoinSilently(identity, roomCode)
  const [choosing, setChoosing] = useState(!returning)
  /**
   * Reopening the form from the lobby. Being seated is not the same as being
   * happy with the name — a player auto-seated back into their old one never
   * saw the choice at all, and anyone can simply change their mind.
   */
  const [editing, setEditing] = useState(false)

  const { view } = room
  const me = view?.players.find((p) => p.id === view.you)
  const inLobby = Boolean(me)

  const takenByOthers = new Set(
    Object.keys(room.taken).filter((id) => room.taken[id] !== identity.playerId),
  )
  const lost = takenByOthers.has(avatarId)

  // Somebody else got the icon this phone was on: move to one still going, so
  // the button never offers something the host will refuse.
  useEffect(() => {
    if (!lost) return
    const free = freeAvatar(takenByOthers)
    if (!free) return
    setAvatarId(free)
    if (chose) setBumped(true)
    setChose(false)
    // Again for each icon, as the replacement can go in the same instant.
  }, [lost, avatarId])

  const iconNote = bumped && !room.problem && (
    <p className="muted" role="status">
      Someone else has your icon, so here’s another.
    </p>
  )

  // A refused join (room full, icon taken) must return the button to a usable
  // state rather than leaving it stuck on "Joining…".
  useEffect(() => {
    // Joining clears the last problem, so one that is here now is new, even if
    // it says the same thing.
    if (room.problem && submitted) setSubmitted(false)
  }, [room.problem, submitted])

  if (room.status === 'error') {
    return (
      <div className="screen screen--center">
        <div className="card stack">
          <h2>Can’t join</h2>
          <p className="error">{room.problem ?? 'Something went wrong.'}</p>
          <button className="btn" onClick={() => window.location.reload()}>
            Try again
          </button>
          {onLeave && (
            <button className="btn btn--ghost" onClick={onLeave}>
              Leave room
            </button>
          )}
        </div>
      </div>
    )
  }

  if (!inLobby && !choosing) {
    return (
      <div className="screen screen--center">
        <div className="stack" style={{ alignItems: 'center', width: '100%', maxWidth: 380 }}>
          <h1 className="brand" style={{ fontSize: '2.5rem' }}>
            Ice<em>Breakers</em>
          </h1>
          <p className="muted">
            Room <strong>{roomCode}</strong>
          </p>

          <AvatarImage avatarId={avatarId} scale={3} />
          <h2>{identity.name}</h2>
          {iconNote || <p className="muted">You played as this last time.</p>}

          <div className="spacer" />

          {room.problem && <p className="error">{room.problem}</p>}

          <button
            className="btn btn--wide"
            disabled={room.status === 'connecting' || submitted}
            onClick={() => {
              setSubmitted(true)
              room.join(sanitizeName(name), avatarId)
            }}
          >
            {room.status === 'connecting'
              ? 'Connecting…'
              : submitted
                ? 'Joining…'
                : `Play as ${identity.name}`}
          </button>
          <button className="btn btn--ghost btn--wide" onClick={() => setChoosing(true)}>
            Be someone else
          </button>
        </div>
      </div>
    )
  }

  if (!inLobby || editing) {
    const trimmed = sanitizeName(name)
    return (
      <div className="screen">
        <div className="stack" style={{ textAlign: 'center' }}>
          <h1 className="brand" style={{ fontSize: '2.5rem' }}>
            Ice<em>Breakers</em>
          </h1>
          <p className="muted">
            Room <strong>{roomCode}</strong>
          </p>
        </div>

        <label className="stack" style={{ gap: 6 }}>
          <span className="muted">Your name</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME_LENGTH}
            placeholder="Name"
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="done"
          />
        </label>

        <div className="stack" style={{ gap: 6 }}>
          <span className="muted">Pick an avatar</span>
          <div className="avatargrid">
            {AVATARS.map((avatar) => (
              <button
                key={avatar.id}
                type="button"
                className={`avatarbtn${avatar.id === avatarId ? ' avatarbtn--on' : ''}`}
                disabled={takenByOthers.has(avatar.id)}
                onClick={() => {
                  setAvatarId(avatar.id)
                  setChose(true)
                  setBumped(false)
                }}
                aria-label={takenByOthers.has(avatar.id) ? `${avatar.id}, taken` : avatar.id}
                aria-pressed={avatar.id === avatarId}
              >
                <AvatarImage avatarId={avatar.id} />
                {takenByOthers.has(avatar.id) && <span className="avatarbtn__taken">Taken</span>}
              </button>
            ))}
          </div>
          {iconNote}
        </div>

        <div className="spacer" />

        {room.problem && <p className="error">{room.problem}</p>}

        <button
          className="btn btn--wide"
          disabled={!trimmed || room.status === 'connecting' || (submitted && !editing)}
          onClick={() => {
            setSubmitted(true)
            setEditing(false)
            // The host takes a new name and avatar from a player it already
            // knows, so this is the same message either way.
            room.join(trimmed, avatarId)
          }}
        >
          {editing
            ? 'Save'
            : room.status === 'connecting'
              ? 'Connecting…'
              : submitted
                ? 'Joining…'
                : 'Join game'}
        </button>

        {editing && (
          <button
            className="btn btn--ghost btn--wide"
            onClick={() => {
              // Put back what is actually in play, so leaving changes them not.
              setName(me?.name ?? identity.name)
              setAvatarId(startingAvatar(me?.avatarId ?? identity.avatarId))
              setEditing(false)
            }}
          >
            Cancel
          </button>
        )}
      </div>
    )
  }

  const connected = view!.players.filter((p) => p.connected).length
  const needed = MIN_PLAYERS_TO_START - connected

  if (view!.phase !== 'lobby') {
    return (
      <>
        {room.status === 'reconnecting' && (
          <div className="hosttrouble" role="status">
            Reconnecting…
          </div>
        )}
        <GameScreen view={view!} clockOffset={room.clockOffset} doodle={room.doodle} actions={room} />
      </>
    )
  }

  return (
    <div className="screen screen--center">
      <div className="stack" style={{ alignItems: 'center', width: '100%', maxWidth: 380 }}>
        <AvatarImage avatarId={me!.avatarId} scale={2} />
        <h2>{me!.name}</h2>
        <p className="muted">
          You’re in. {connected} player{connected === 1 ? '' : 's'} here.
        </p>
        <div className="badges">
          {view!.players
            .filter((player) => player.connected && player.id !== view!.you)
            .map((player) => (
              <PlayerBadge key={player.id} player={player} stacked />
            ))}
        </div>

        <button
          type="button"
          className="linkbtn"
          onClick={() => {
            // Open on what is actually in play rather than whatever was
            // loaded at startup, which may be a name since changed.
            setName(me!.name)
            setAvatarId(startingAvatar(me!.avatarId))
            setChose(false)
            setBumped(false)
            setEditing(true)
          }}
        >
          Change name or icon
        </button>

        {room.status === 'reconnecting' && <p className="error">Reconnecting…</p>}

        <div className="spacer" />

        {view!.canStart ? (
          <button className="btn btn--wide" onClick={room.start}>
            Start the game
          </button>
        ) : me!.isLeader ? (
          <p className="muted">
            Need {needed} more player{needed === 1 ? '' : 's'} before you can start.
          </p>
        ) : (
          <p className="muted">Waiting for the host to start…</p>
        )}
      </div>
    </div>
  )
}
