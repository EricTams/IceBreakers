import type { ErrorCode } from '../shared/protocol'
import {
  ANSWER_MS,
  MADLIBS_PER_PLAYER,
  MADLIB_MS,
  MAX_ANSWER_LENGTH,
  MAX_MADLIB_LENGTH,
  MAX_PLAYERS,
  MIN_PLAYERS_TO_START,
  type Matchup,
  type Player,
  type PlayerId,
  READ_MS,
  RECOVERY_GRACE_MS,
  REVEAL_MS,
  type RoomState,
  SCORES_MS,
  type Side,
  VOTE_MS,
  activePlayers,
  sanitizeName,
  sanitizeText,
} from '../shared/gameState'
import { isAvatar } from '../shared/avatars'
import { draw } from './deck'
import { dealRound } from './matchups'
import { MADLIB_PROMPTS } from './prompts'
import { pointsByPlayer } from './scoring'
import { HOUSE_WORDS } from './words'

/**
 * Everything that can change the room. The reducer is pure — no React, no
 * PeerJS, no timers — so the whole game is testable without a browser. The
 * host drives time forward by sending TICK; the reducer decides what that
 * means.
 */
export type GameEvent =
  | {
      type: 'JOIN'
      playerId: PlayerId
      secret: string
      name: string
      avatarId: string
      /** Playing on the device that opened the room, which makes them its leader. */
      isHost?: boolean
      now: number
    }
  | { type: 'DISCONNECT'; playerId: PlayerId }
  /** A null player is the host's own shared screen, which has no seat. */
  | { type: 'START'; playerId: PlayerId | null; now: number }
  | { type: 'ANSWER'; playerId: PlayerId; taskId: string; text: string; now: number }
  | { type: 'READ'; playerId: PlayerId; matchupId: string; now: number }
  | { type: 'VOTE'; playerId: PlayerId; matchupId: string; side: Side; now: number }
  | { type: 'THUMB'; playerId: PlayerId; matchupId: string; side: Side; on: boolean }
  | { type: 'TICK'; now: number }
  | { type: 'RESTART'; playerId: PlayerId | null }
  /** The host tab was suspended for `gap` ms and could not run the game. */
  | { type: 'SUSPENDED'; gap: number }

export type Rejection = { code: ErrorCode; message: string }

export interface ReduceResult {
  state: RoomState
  /** Set when the event was refused; state is returned unchanged. */
  rejection?: Rejection
}

export function reduce(state: RoomState, event: GameEvent): ReduceResult {
  switch (event.type) {
    case 'JOIN':
      return join(state, event)
    case 'DISCONNECT':
      return disconnect(state, event.playerId)
    case 'START':
      return start(state, event.playerId, event.now)
    case 'ANSWER':
      return answer(state, event)
    case 'READ':
      return read(state, event)
    case 'VOTE':
      return vote(state, event)
    case 'THUMB':
      return thumb(state, event)
    case 'TICK':
      return { state: advanceIfDue(state, event.now) }
    case 'RESTART':
      return restart(state, event.playerId)
    case 'SUSPENDED':
      return { state: absorbSuspension(state, event.gap) }
  }
}

/**
 * The host's timers stop when its tab is suspended — backgrounded on a phone,
 * or a sleeping laptop — but Date.now() keeps advancing. Without this the next
 * tick would see the deadline as long expired and race through phases. Time
 * nobody could play is not play time, so deadlines move with the gap.
 */
function absorbSuspension(state: RoomState, gap: number): RoomState {
  if (gap <= 0 || state.deadline === null) return state

  return {
    ...state,
    deadline: state.deadline + gap,
    // Players were cut off for that whole gap, so give them the same window to
    // reconnect that a host restart gets.
    recoveringUntil: Math.max(state.recoveringUntil ?? 0, Date.now() + RECOVERY_GRACE_MS),
  }
}

/**
 * Back to the lobby with the same room and players, scores cleared. Keeps the
 * room code alive so nobody has to rescan the QR code between games.
 */
function restart(state: RoomState, playerId: PlayerId | null): ReduceResult {
  if (state.phase !== 'finalResults') {
    return { state, rejection: { code: 'invalid', message: 'The game is not over yet.' } }
  }
  if (playerId !== null && state.leaderId !== playerId) {
    return { state, rejection: { code: 'invalid', message: 'Only the host can restart.' } }
  }

  return {
    state: {
      ...state,
      phase: 'lobby',
      roundIndex: 0,
      madlibs: [],
      matchups: [],
      matchupIndex: 0,
      deadline: null,
      // Players who dropped out during the last game don't carry into the new
      // one, so a stale name isn't stuck on the lobby screen forever.
      players: state.players.filter((p) => p.connected).map((p) => ({ ...p, score: 0 })),
    },
  }
}

// --- lobby ------------------------------------------------------------------

function join(state: RoomState, event: Extract<GameEvent, { type: 'JOIN' }>): ReduceResult {
  const existing = state.players.find((p) => p.id === event.playerId)

  if (existing) {
    // Reclaiming a seat after a disconnect (screen lock, tab suspend, refresh).
    // The secret is what stops another client from stealing the seat.
    if (existing.secret !== event.secret) {
      return {
        state,
        rejection: { code: 'bad-secret', message: 'That seat belongs to someone else.' },
      }
    }
    // Their own icon stands if they ask for one that has gone. Refusing would
    // cost them the seat over it.
    const free = avatarFree(state, event)
    const players = state.players.map((p) =>
      p.id === event.playerId
        ? {
            ...p,
            connected: true,
            name: sanitizeName(event.name) || p.name,
            avatarId: free ? event.avatarId : p.avatarId,
          }
        : p,
    )
    return { state: seated({ ...state, players }, event) }
  }

  // New players may only arrive in the lobby; a game in progress is closed.
  if (state.phase !== 'lobby') {
    return {
      state,
      rejection: { code: 'game-in-progress', message: 'That game has already started.' },
    }
  }

  if (state.players.length >= MAX_PLAYERS) {
    return {
      state,
      rejection: { code: 'room-full', message: `This room is full (${MAX_PLAYERS} players).` },
    }
  }

  const name = sanitizeName(event.name)
  if (!name) {
    return { state, rejection: { code: 'invalid', message: 'Pick a name first.' } }
  }

  if (!avatarFree(state, event)) {
    return {
      state,
      rejection: { code: 'avatar-taken', message: 'Someone just took that icon. Pick another.' },
    }
  }

  const player: Player = {
    id: event.playerId,
    secret: event.secret,
    name: dedupeName(name, state.players),
    avatarId: event.avatarId,
    connected: true,
    score: 0,
    joinedAt: event.now,
  }

  return { state: seated({ ...state, players: [...state.players, player] }, event) }
}

/** Icons are one each, first come first served. */
function avatarFree(
  state: RoomState,
  { playerId, avatarId }: Pick<Player, 'avatarId'> & { playerId: PlayerId },
): boolean {
  return (
    isAvatar(avatarId) && !state.players.some((p) => p.avatarId === avatarId && p.id !== playerId)
  )
}

/**
 * Whoever is playing on the host device leads, even if a quick scanner got
 * into the room before they had finished picking a name.
 */
function seated(state: RoomState, event: Extract<GameEvent, { type: 'JOIN' }>): RoomState {
  return event.isHost ? { ...state, leaderId: event.playerId } : withLeader(state)
}

function disconnect(state: RoomState, playerId: PlayerId): ReduceResult {
  const player = state.players.find((p) => p.id === playerId)
  if (!player) return { state }

  // In the lobby a leaver is really gone, so free the slot. Mid-game we keep
  // the seat (and its score and answers) so a locked phone can come back.
  const players =
    state.phase === 'lobby'
      ? state.players.filter((p) => p.id !== playerId)
      : state.players.map((p) => (p.id === playerId ? { ...p, connected: false } : p))

  return { state: withReader(withLeader({ ...state, players })) }
}

function start(state: RoomState, playerId: PlayerId | null, now: number): ReduceResult {
  if (state.phase !== 'lobby') {
    return {
      state,
      rejection: { code: 'game-in-progress', message: 'The game is already running.' },
    }
  }
  if (playerId !== null && state.leaderId !== playerId) {
    return {
      state,
      rejection: { code: 'invalid', message: 'Only the host can start the game.' },
    }
  }
  if (connectedCount(state) < MIN_PLAYERS_TO_START) {
    return {
      state,
      rejection: { code: 'invalid', message: `Need at least ${MIN_PLAYERS_TO_START} players.` },
    }
  }

  return { state: beginMadlibs(state, now) }
}

// --- round play -------------------------------------------------------------

function refuse(state: RoomState, message: string): ReduceResult {
  return { state, rejection: { code: 'invalid', message } }
}

function answer(state: RoomState, event: Extract<GameEvent, { type: 'ANSWER' }>): ReduceResult {
  if (state.phase === 'madlibs') {
    const text = sanitizeText(event.text, MAX_MADLIB_LENGTH)
    if (!text) return refuse(state, 'Write something first.')
    const isTask = (id: string, author: PlayerId): boolean =>
      id === event.taskId && author === event.playerId
    if (!state.madlibs.some((m) => isTask(m.id, m.playerId))) {
      return refuse(state, 'That blank is not yours to fill.')
    }
    const madlibs = state.madlibs.map((m) =>
      isTask(m.id, m.playerId) ? { ...m, answer: text } : m,
    )
    return { state: advanceIfDue({ ...state, madlibs }, event.now) }
  }

  if (state.phase === 'answering') {
    const text = sanitizeText(event.text, MAX_ANSWER_LENGTH)
    if (!text) return refuse(state, 'Write something first.')
    const matchup = state.matchups.find((m) => m.id === event.taskId)
    if (!matchup || sideOf(matchup, event.playerId) === null) {
      return refuse(state, 'Those words are not yours to link.')
    }
    const entries = matchup.entries.map((entry) =>
      entry.playerId === event.playerId ? { ...entry, text } : entry,
    ) as Matchup['entries']
    return { state: advanceIfDue(withMatchup(state, { ...matchup, entries }), event.now) }
  }

  return refuse(state, 'Time is up for that one.')
}

function read(state: RoomState, event: Extract<GameEvent, { type: 'READ' }>): ReduceResult {
  const matchup = currentMatchup(state)
  if (state.phase !== 'reading' || matchup?.id !== event.matchupId) {
    return refuse(state, 'That one has already been read.')
  }
  if (matchup.readerId !== event.playerId) return refuse(state, 'It is not your turn to read.')
  return { state: beginVoting(state, event.now) }
}

function vote(state: RoomState, event: Extract<GameEvent, { type: 'VOTE' }>): ReduceResult {
  const matchup = currentMatchup(state)
  if (state.phase !== 'voting' || matchup?.id !== event.matchupId) {
    return refuse(state, 'Voting is not open.')
  }
  if (sideOf(matchup, event.playerId) !== null) {
    return refuse(state, 'You cannot vote in your own head-to-head.')
  }
  // The buttons go once a vote is in, so a second is only ever a double tap.
  if (event.playerId in matchup.votes) return refuse(state, 'Your vote is already in.')
  const votes = { ...matchup.votes, [event.playerId]: event.side }
  return { state: advanceIfDue(withMatchup(state, { ...matchup, votes }), event.now) }
}

/**
 * Applause, during the reveal only: next to an open vote it gets mistaken for
 * one. For anyone, the opponent included, but not on top of their own vote.
 */
function thumb(state: RoomState, event: Extract<GameEvent, { type: 'THUMB' }>): ReduceResult {
  const matchup = currentMatchup(state)
  if (state.phase !== 'reveal' || matchup?.id !== event.matchupId) {
    return refuse(state, 'You can only do that during the results.')
  }
  if (sideOf(matchup, event.playerId) === event.side) {
    return refuse(state, 'You cannot thumbs-up your own.')
  }
  if (matchup.votes[event.playerId] === event.side) {
    return refuse(state, 'You already voted for that one.')
  }
  if (matchup.entries[event.side].text === null) return refuse(state, 'There is nothing there.')

  const others = (matchup.thumbs[event.playerId] ?? []).filter((side) => side !== event.side)
  const thumbs = {
    ...matchup.thumbs,
    [event.playerId]: event.on ? [...others, event.side] : others,
  }
  return { state: withMatchup(state, { ...matchup, thumbs }) }
}

/**
 * Who the room is waiting for. Players who left are not waited for, and
 * phases that only run out a clock are waiting for nobody.
 */
export function pendingPlayers(state: RoomState): PlayerId[] {
  const active = activePlayers(state).map((player) => player.id)
  const matchup = currentMatchup(state)

  switch (state.phase) {
    case 'madlibs':
      return active.filter((id) =>
        state.madlibs.some((m) => m.playerId === id && m.answer === null),
      )
    case 'answering':
      return active.filter((id) =>
        state.matchups.some((m) => m.entries.some((e) => e.playerId === id && e.text === null)),
      )
    case 'reading':
      return active.filter((id) => id === matchup?.readerId)
    case 'voting':
      return active.filter(
        (id) => matchup && sideOf(matchup, id) === null && !(id in matchup.votes),
      )
    default:
      return []
  }
}

/** The phases with a canvas: everyone writes at their own pace. */
export function isWriting(state: RoomState): boolean {
  return state.phase === 'madlibs' || state.phase === 'answering'
}

/** Drawing is for passing the time once there is nothing left to write. */
export function mayDraw(state: RoomState, playerId: PlayerId): boolean {
  return isWriting(state) && !pendingPlayers(state).includes(playerId)
}

/**
 * The single place phases move forward. Called on every tick and after any
 * event that could complete a phase early, so a phase ends the moment everyone
 * is done rather than waiting out the clock.
 */
function advanceIfDue(state: RoomState, now: number): RoomState {
  const expired = state.deadline !== null && now >= state.deadline

  /**
   * "Everyone is done" is only meaningful when the room is actually assembled.
   * Two cases make it vacuously true and would race through whole rounds:
   * nobody is connected at all, or the room is still recovering from a host
   * restart and only the first phone back has reported in. In both, the clock
   * is the only thing allowed to advance a phase.
   */
  const assembled =
    activePlayers(state).length > 0 &&
    (state.recoveringUntil === null || now >= state.recoveringUntil)
  const done = expired || (assembled && pendingPlayers(state).length === 0)

  switch (state.phase) {
    case 'madlibs':
      return done ? beginRound({ ...state, roundIndex: 0 }, now) : state
    case 'answering':
      return done ? beginMatchup(state, 0, now) : state
    case 'reading':
      // Only the button or the clock: a reader who has dropped is replaced
      // rather than skipped, so an empty waiting list means nothing here.
      return expired ? beginVoting(state, now) : state
    case 'voting':
      return done ? { ...state, phase: 'reveal', deadline: now + REVEAL_MS } : state
    case 'reveal':
      return expired ? beginMatchup(bankPoints(state), state.matchupIndex + 1, now) : state
    case 'roundScores':
      return expired ? beginRound({ ...state, roundIndex: state.roundIndex + 1 }, now) : state
    default:
      return state
  }
}

function beginMadlibs(state: RoomState, now: number): RoomState {
  const players = activePlayers(state)
  const { drawn, rest } = draw(
    state.promptPool,
    MADLIB_PROMPTS,
    players.length * MADLIBS_PER_PLAYER,
  )

  return {
    ...state,
    phase: 'madlibs',
    roundIndex: 0,
    promptPool: rest,
    madlibs: drawn.map((prompt, i) => ({
      id: `w${i}`,
      playerId: players[i % players.length]!.id,
      prompt,
      answer: null,
      used: false,
    })),
    matchups: [],
    matchupIndex: 0,
    deadline: now + MADLIB_MS,
  }
}

function beginRound(state: RoomState, now: number): RoomState {
  // Someone away is dealt out, unless that leaves too few to play: then
  // everyone is dealt in, on the chance their phones find their way back.
  const active = activePlayers(state)
  const players = active.length >= MIN_PLAYERS_TO_START ? active : state.players
  // Two each, so a matchup nobody wrote a word for still has a pair.
  const { drawn, rest } = draw(state.wordPool, HOUSE_WORDS, players.length * 2)
  const { matchups, madlibs } = dealRound(
    players.map((player) => player.id),
    state.madlibs,
    drawn,
    state.roundIndex,
  )

  return {
    ...state,
    phase: 'answering',
    wordPool: rest,
    madlibs,
    matchups,
    matchupIndex: 0,
    deadline: now + ANSWER_MS,
  }
}

/** Opens the next head-to-head from `index` on, or closes the round. */
function beginMatchup(state: RoomState, index: number, now: number): RoomState {
  const matchup = state.matchups[index]
  if (!matchup) {
    return state.roundIndex + 1 >= state.totalRounds
      ? { ...state, phase: 'finalResults', deadline: null }
      : { ...state, phase: 'roundScores', deadline: now + SCORES_MS }
  }

  const answered = matchup.entries.filter((entry) => entry.text !== null).length
  // Nobody wrote anything, so there is nothing to show.
  if (answered === 0) return beginMatchup(state, index + 1, now)

  const opened = { ...state, matchupIndex: index }
  // One answer has nothing to be voted against: it wins by turning up.
  if (answered === 1) return { ...opened, phase: 'reveal', deadline: now + REVEAL_MS }
  return withReader({ ...opened, phase: 'reading', deadline: now + READ_MS })
}

function beginVoting(state: RoomState, now: number): RoomState {
  return { ...state, phase: 'voting', deadline: now + VOTE_MS }
}

function bankPoints(state: RoomState): RoomState {
  const matchup = currentMatchup(state)
  if (!matchup) return state
  const points = pointsByPlayer(matchup, state.roundIndex)
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      score: player.score + (points[player.id] ?? 0),
    })),
  }
}

// --- helpers ----------------------------------------------------------------

export function currentMatchup(state: RoomState): Matchup | null {
  return state.matchups[state.matchupIndex] ?? null
}

export function sideOf(matchup: Matchup, playerId: PlayerId): Side | null {
  if (matchup.entries[0].playerId === playerId) return 0
  if (matchup.entries[1].playerId === playerId) return 1
  return null
}

function withMatchup(state: RoomState, next: Matchup): RoomState {
  return { ...state, matchups: state.matchups.map((m) => (m.id === next.id ? next : m)) }
}

/**
 * Hands the reading to someone who is here, if whoever had it has gone. Not to
 * either contestant, who would be reading out their own answer.
 */
function withReader(state: RoomState): RoomState {
  const matchup = currentMatchup(state)
  if (state.phase !== 'reading' || !matchup) return state
  const active = activePlayers(state).map((player) => player.id)
  if (matchup.readerId && active.includes(matchup.readerId)) return state

  const standIn = active.find((id) => sideOf(matchup, id) === null)
  return standIn ? withMatchup(state, { ...matchup, readerId: standIn }) : state
}

/**
 * The leader is the longest-connected player. Recomputed after every roster
 * change so the room is never stuck waiting on someone who already left.
 */
function withLeader(state: RoomState): RoomState {
  const current = state.players.find((p) => p.id === state.leaderId)
  if (current?.connected) return state

  const successor = state.players
    .filter((p) => p.connected)
    .sort((a, b) => a.joinedAt - b.joinedAt)[0]

  return { ...state, leaderId: successor?.id ?? null }
}

/** Two players named "Sam" on a shared screen is confusing; make it "Sam 2". */
function dedupeName(name: string, players: Player[]): string {
  const taken = new Set(players.map((p) => p.name.toLowerCase()))
  if (!taken.has(name.toLowerCase())) return name

  for (let suffix = 2; suffix < 100; suffix++) {
    const candidate = `${name} ${suffix}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
  return name
}

export function connectedCount(state: RoomState): number {
  return state.players.filter((p) => p.connected).length
}

export function canStart(state: RoomState): boolean {
  return state.phase === 'lobby' && connectedCount(state) >= MIN_PLAYERS_TO_START
}
