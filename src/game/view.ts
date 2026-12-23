import {
  type Matchup,
  type PlayerId,
  type RoomState,
  type Side,
  publicPlayers,
} from '../shared/gameState'
import type { MatchupView, RevealedSide, RoomView, Task } from '../shared/view'
import { canStart, currentMatchup, pendingPlayers, sideOf } from './reducer'
import { tallyMatchup } from './scoring'

/** What `you` may see of the room. Null is the shared screen. */
export function viewFor(state: RoomState, you: PlayerId | null): RoomView {
  const mayRun = you === null || state.leaderId === you
  const matchup = currentMatchup(state)
  const showing =
    state.phase === 'reading' || state.phase === 'voting' || state.phase === 'reveal'

  return {
    phase: state.phase,
    roomCode: state.roomCode,
    players: publicPlayers(state),
    you,
    roundIndex: state.roundIndex,
    totalRounds: state.totalRounds,
    canStart: canStart(state) && mayRun,
    canRestart: state.phase === 'finalResults' && mayRun,
    deadline: state.deadline,
    waitingOn: pendingPlayers(state),
    ...(you !== null ? { tasks: tasksFor(state, you) } : {}),
    ...(showing && matchup ? { matchup: matchupView(state, matchup, you) } : {}),
  }
}

function tasksFor(state: RoomState, you: PlayerId): Task[] {
  if (state.phase === 'madlibs') {
    return state.madlibs
      .filter((madlib) => madlib.playerId === you)
      .map(({ id, prompt, answer }) => ({ kind: 'madlib', id, prompt, answer }))
  }
  if (state.phase === 'answering') {
    return state.matchups.flatMap((matchup): Task[] => {
      const side = sideOf(matchup, you)
      if (side === null) return []
      const { id, words } = matchup
      return [{ kind: 'link', id, words, answer: matchup.entries[side].text }]
    })
  }
  return []
}

function matchupView(state: RoomState, matchup: Matchup, you: PlayerId | null): MatchupView {
  const mayReadAhead = you !== null && matchup.readerId === you
  return {
    id: matchup.id,
    index: state.matchupIndex,
    total: state.matchups.length,
    words: matchup.words,
    readerId: matchup.readerId,
    yourSide: you === null ? null : sideOf(matchup, you),
    yourVote: you === null ? null : (matchup.votes[you] ?? null),
    yourThumbs: you === null ? [] : (matchup.thumbs[you] ?? []),
    ...(state.phase !== 'reading' || mayReadAhead
      ? { answers: [matchup.entries[0].text, matchup.entries[1].text] }
      : {}),
    ...(state.phase === 'reveal' ? { reveal: revealOf(state, matchup) } : {}),
  }
}

/** Authorship, votes and points, once voting has closed. */
function revealOf(state: RoomState, matchup: Matchup): NonNullable<MatchupView['reveal']> {
  const results = tallyMatchup(matchup, state.roundIndex)
  const madlib = state.madlibs.find((entry) => entry.id === matchup.madlibId)

  const side = (index: Side): RevealedSide => ({
    playerId: matchup.entries[index].playerId,
    voters: Object.keys(matchup.votes).filter((id) => matchup.votes[id] === index),
    thumbs: results[index].thumbs,
    points: results[index].points,
    won: results[index].won,
  })

  return {
    sides: [side(0), side(1)],
    source: madlib ? { playerId: madlib.playerId, prompt: madlib.prompt } : null,
  }
}
