import type { Phase, PlayerId, PublicPlayer, Side } from './gameState'

/**
 * The room as one screen is allowed to see it. The host builds one of these
 * per phone, and one more for the shared screen, so nothing a player should
 * not know yet is ever on the wire to be read.
 */
export interface RoomView {
  phase: Phase
  roomCode: string
  players: PublicPlayer[]
  /** Null on the shared screen, which has no seat. */
  you: PlayerId | null
  roundIndex: number
  totalRounds: number
  canStart: boolean
  canRestart: boolean
  /** Absolute epoch ms on the host's clock; null when the phase is untimed. */
  deadline: number | null
  /** Who has yet to finish the current phase. */
  waitingOn: PlayerId[]
  /** Present while writing: what this player has been dealt. */
  tasks?: Task[]
  /** Present while a head-to-head is on. */
  matchup?: MatchupView
}

/** Something to write: a madlib has a prompt, a link has two words. */
export type Task = { id: string; answer: string | null } & (
  | { kind: 'madlib'; prompt: string }
  | { kind: 'link'; words: [string, string] }
)

export interface MatchupView {
  id: string
  index: number
  total: number
  words: [string, string]
  readerId: PlayerId | null
  /** Which answer is this player's, if they are in it. */
  yourSide: Side | null
  yourVote: Side | null
  yourThumbs: Side[]
  /** Withheld from everyone but the reader until it has been read out. */
  answers?: [AnswerView, AnswerView]
  /** Present once the votes are in. */
  reveal?: {
    sides: [RevealedSide, RevealedSide]
    /** The madlib the second word came from, and who filled it in. */
    source: { playerId: PlayerId; prompt: string } | null
  }
}

/** Null when its author wrote nothing. Never carries the author. */
export type AnswerView = string | null

export interface RevealedSide {
  playerId: PlayerId
  voters: PlayerId[]
  thumbs: number
  points: number
  won: boolean
}
