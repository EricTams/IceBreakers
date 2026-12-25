/** Types describing the room as the host sees it. What phones see is in view.ts. */

export type PlayerId = string

export type Phase =
  | 'lobby'
  /** Everyone fills in their five blanks, which become the words of the game. */
  | 'madlibs'
  /** Everyone links the pairs of words they were dealt this round. */
  | 'answering'
  /** One head-to-head: its reader has the floor. */
  | 'reading'
  | 'voting'
  | 'reveal'
  /** Standings between rounds. */
  | 'roundScores'
  | 'finalResults'

/** Everything the host knows about a player, including private fields. */
export interface Player {
  id: PlayerId
  /** Proves seat ownership on reconnect so nobody can hijack a PlayerId. */
  secret: string
  name: string
  avatarId: string
  connected: boolean
  score: number
  /** Join order decides leader succession. */
  joinedAt: number
}

/** The subset of a player that is safe to broadcast to everyone. */
export interface PublicPlayer {
  id: PlayerId
  name: string
  avatarId: string
  connected: boolean
  score: number
  isLeader: boolean
}

export interface Madlib {
  id: string
  playerId: PlayerId
  prompt: string
  answer: string | null
  /** Already dealt into a matchup, so it is not dealt again. */
  used: boolean
}

/** Which of a matchup's two answers. Ballots carry this, never an author. */
export type Side = 0 | 1

export interface Entry {
  playerId: PlayerId
  text: string | null
}

/** Two players linking the same two words. */
export interface Matchup {
  id: string
  /** One from our list, one from somebody's madlib. */
  words: [string, string]
  /** Where the second word came from. Null when nobody had a madlib to spare. */
  madlibId: string | null
  /** Whoever wrote the madlib, unless they have left and someone stood in. */
  readerId: PlayerId | null
  entries: [Entry, Entry]
  votes: Record<PlayerId, Side>
  thumbs: Record<PlayerId, Side[]>
}

export interface RoomState {
  roomCode: string
  phase: Phase
  players: Player[]
  /** Whose "start" is honored. Null when the room is empty. */
  leaderId: PlayerId | null
  roundIndex: number
  totalRounds: number
  madlibs: Madlib[]
  /** This round's head-to-heads, played in order. */
  matchups: Matchup[]
  matchupIndex: number
  /** Shuffled and drawn from the front, so neither repeats until it runs dry. */
  promptPool: string[]
  wordPool: string[]
  /** Absolute epoch ms for the current phase, or null when untimed. */
  deadline: number | null
  /**
   * Set while the room is recovering from a host restart. Players trickle back
   * one at a time, and the first to return may already have answered — which
   * would satisfy "everyone here is done" and end the phase before the rest
   * reconnect. Until this passes, only the clock may advance a phase.
   */
  recoveringUntil: number | null
}

export const MAX_PLAYERS = 8
/** Two to play a head-to-head, and one who is not in it to read it and vote. */
export const MIN_PLAYERS_TO_START = 3
export const MAX_NAME_LENGTH = 12
export const MAX_MADLIB_LENGTH = 40
export const MAX_ANSWER_LENGTH = 60
export const DEFAULT_ROUNDS = 3
export const MADLIBS_PER_PLAYER = 5

/** Phase durations. Writing dominates; the rest keep the game moving. */
export const MADLIB_MS = 150_000
export const ANSWER_MS = 90_000
/** Only a backstop for a reader who has wandered off; the button ends it. */
export const READ_MS = 45_000
export const VOTE_MS = 25_000
export const REVEAL_MS = 12_000
export const SCORES_MS = 10_000

/** The end of a countdown, when it turns urgent and the low-time loop plays. */
export const LOW_TIME_MS = 10_000

/**
 * How long a resumed room waits for phones to find their way back. Clients
 * retry with backoff capped at 8s, so this covers a couple of attempts.
 */
export const RECOVERY_GRACE_MS = 20_000

export function createRoom(roomCode: string): RoomState {
  return {
    roomCode,
    phase: 'lobby',
    players: [],
    leaderId: null,
    roundIndex: 0,
    totalRounds: DEFAULT_ROUNDS,
    madlibs: [],
    matchups: [],
    matchupIndex: 0,
    promptPool: [],
    wordPool: [],
    deadline: null,
    recoveringUntil: null,
  }
}

export function publicPlayers(state: RoomState): PublicPlayer[] {
  return state.players.map((player) => ({
    id: player.id,
    name: player.name,
    avatarId: player.avatarId,
    connected: player.connected,
    score: player.score,
    isLeader: player.id === state.leaderId,
  }))
}

/** Players who are actually in the round — a disconnected phone can't answer. */
export function activePlayers(state: RoomState): Player[] {
  return state.players.filter((player) => player.connected)
}

/** Trims whitespace, collapses runs, and caps the length before anything is displayed. */
export function sanitizeText(raw: string, maxLength: number): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLength).trim()
}

export function sanitizeName(raw: string): string {
  return sanitizeText(raw, MAX_NAME_LENGTH)
}
