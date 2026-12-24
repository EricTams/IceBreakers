import { CANVAS_CELLS, MAX_DRAW_CELLS, type Shade, type Stroke } from './doodle'
import type { PlayerId, Side } from './gameState'
import type { RoomView } from './view'

/**
 * Bumped whenever the wire format changes incompatibly. GitHub Pages caches
 * aggressively, so a phone can easily be running yesterday's bundle against
 * today's host; the host checks this and tells them to refresh rather than
 * failing in some confusing downstream way.
 */
export const PROTOCOL_VERSION = 2

/**
 * Client -> Host. Every message is an *intent*, never a fact: the client asks
 * to vote, it never announces its own score.
 */
export type ClientMessage =
  | {
      t: 'hello'
      protocol: number
      /**
       * The commit this phone's bundle was built from.
       *
       * The protocol number only moves when somebody remembers to move it, so
       * two builds that disagree about anything else shake hands happily and
       * then behave differently. This is exact and moves by itself.
       */
      build: string
      playerId: PlayerId
      /** Proves this client owns the seat when reclaiming after a disconnect. */
      secret: string
      name: string
      avatarId: string
      clientTime: number
    }
  | { t: 'start' }
  | { t: 'restart' }
  /** Fills in a madlib or links a pair, whichever the task id names. */
  | { t: 'answer'; taskId: string; text: string }
  /**
   * These name their matchup, so one sent as the room moves on is refused
   * rather than landing on the next pair.
   */
  | { t: 'read'; matchupId: string }
  | { t: 'vote'; matchupId: string; side: Side }
  | { t: 'thumb'; matchupId: string; side: Side; on: boolean }
  /**
   * Pixels for the shared canvas. Which colour is the host's to say, from the
   * player's icon. `at` is when, on the host's clock.
   */
  | { t: 'draw'; at: number; shade: Shade; cells: number[] }
  | { t: 'ping'; clientTime: number }

/** Host -> Client. The host is the single source of truth. */
export type HostMessage =
  | { t: 'welcome'; you: PlayerId; roomCode: string; hostTime: number }
  | { t: 'state'; view: RoomView }
  /**
   * Who has which icon. Goes to phones that have not joined yet too, since
   * they are the ones choosing.
   */
  | { t: 'icons'; taken: TakenIcons }
  /** The whole canvas, in place of whatever the phone had. See Doodle.load. */
  | { t: 'canvas'; pixels: string }
  /** What has been drawn since. Kept out of the view, which is far bigger. */
  | { t: 'paint'; strokes: Stroke[] }
  | { t: 'pong'; clientTime: number; hostTime: number }
  | { t: 'error'; code: ErrorCode; message: string }

/** Icon id to whoever has it. */
export type TakenIcons = Record<string, PlayerId>

export type ErrorCode =
  | 'room-full'
  /** Somebody got to that icon first. The player has to pick again. */
  | 'avatar-taken'
  | 'protocol-mismatch'
  | 'bad-secret'
  | 'game-in-progress'
  /**
   * This connection is not holding a seat, whatever the client believes.
   * Sent instead of dropping the message, because a client convinced it is
   * seated will go on sending into the void and nothing will ever say why.
   */
  | 'not-seated'
  | 'invalid'

export type RefusalKind =
  /** Asking again gets the same answer; the player has to do something. */
  | 'terminal'
  /** True of the room right now, not of this player. Worth asking again. */
  | 'retry-later'
  /** One action was rejected. The seat, if there is one, is unaffected. */
  | 'action'

/**
 * How to treat a refusal from the host.
 *
 * `room-full` and `game-in-progress` describe the state of the room rather
 * than anything about the player: a seat frees when somebody drops, and a
 * game that has started will finish. `bad-secret` and `protocol-mismatch`
 * describe this client, and asking again with the same secret — or the same
 * stale bundle — gets the same answer every time.
 */
export function refusalKind(code: ErrorCode): RefusalKind {
  switch (code) {
    case 'protocol-mismatch':
    case 'bad-secret':
      return 'terminal'
    case 'room-full':
    case 'game-in-progress':
    // Whatever lost the seat, saying hello again is what gets it back, and
    // the client already knows who it was.
    case 'not-seated':
      return 'retry-later'
    case 'avatar-taken':
    case 'invalid':
      return 'action'
  }
}

/**
 * Payloads are untyped at runtime, so validate the shape of anything arriving
 * over the wire before the game logic touches it. Text is cleaned and capped
 * separately, in the reducer.
 */
export function parseClientMessage(data: unknown): ClientMessage | null {
  if (typeof data !== 'object' || data === null) return null
  const msg = data as Record<string, unknown>

  switch (msg['t']) {
    case 'hello':
      if (
        typeof msg['protocol'] !== 'number' ||
        typeof msg['playerId'] !== 'string' ||
        typeof msg['secret'] !== 'string' ||
        typeof msg['name'] !== 'string' ||
        typeof msg['avatarId'] !== 'string' ||
        typeof msg['clientTime'] !== 'number'
      ) {
        return null
      }
      return {
        t: 'hello',
        protocol: msg['protocol'],
        // Missing on a bundle old enough not to send it, which reads as a
        // mismatch and gets the same answer as any other wrong build.
        build: typeof msg['build'] === 'string' ? msg['build'] : '',
        playerId: msg['playerId'],
        secret: msg['secret'],
        name: msg['name'],
        avatarId: msg['avatarId'],
        clientTime: msg['clientTime'],
      }

    case 'start':
      return { t: 'start' }

    case 'restart':
      return { t: 'restart' }

    case 'answer':
      if (typeof msg['taskId'] !== 'string' || typeof msg['text'] !== 'string') return null
      return { t: 'answer', taskId: msg['taskId'], text: msg['text'] }

    case 'read':
      if (typeof msg['matchupId'] !== 'string') return null
      return { t: 'read', matchupId: msg['matchupId'] }

    case 'vote':
      if (typeof msg['matchupId'] !== 'string' || !isSide(msg['side'])) return null
      return { t: 'vote', matchupId: msg['matchupId'], side: msg['side'] }

    case 'thumb':
      if (
        typeof msg['matchupId'] !== 'string' ||
        !isSide(msg['side']) ||
        typeof msg['on'] !== 'boolean'
      ) {
        return null
      }
      return { t: 'thumb', matchupId: msg['matchupId'], side: msg['side'], on: msg['on'] }

    case 'draw': {
      const { at, shade, cells } = msg
      if (
        typeof at !== 'number' ||
        !Number.isFinite(at) ||
        !isSide(shade) ||
        !Array.isArray(cells) ||
        cells.length > MAX_DRAW_CELLS ||
        !cells.every((cell) => Number.isInteger(cell) && cell >= 0 && cell < CANVAS_CELLS)
      ) {
        return null
      }
      return { t: 'draw', at, shade, cells }
    }

    case 'ping':
      if (typeof msg['clientTime'] !== 'number') return null
      return { t: 'ping', clientTime: msg['clientTime'] }

    default:
      return null
  }
}

function isSide(value: unknown): value is Side {
  return value === 0 || value === 1
}

export function parseHostMessage(data: unknown): HostMessage | null {
  if (typeof data !== 'object' || data === null) return null
  const msg = data as Record<string, unknown>

  switch (msg['t']) {
    case 'welcome':
    case 'state':
    case 'icons':
    case 'canvas':
    case 'paint':
    case 'pong':
    case 'error':
      // The host is trusted (it is the server), so a tag check is enough here;
      // clients only ever render this data.
      return msg as unknown as HostMessage
    default:
      return null
  }
}
