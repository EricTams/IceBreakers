import { describe, expect, it } from 'vitest'

import {
  MADLIBS_PER_PLAYER,
  MAX_PLAYERS,
  READ_MS,
  REVEAL_MS,
  type RoomState,
  SCORES_MS,
  type Side,
  VOTE_MS,
  createRoom,
} from '../shared/gameState'
import { AVATARS } from '../shared/avatars'
import { type GameEvent, currentMatchup, mayDraw, pendingPlayers, reduce, sideOf } from './reducer'
import { tallyMatchup } from './scoring'
import { viewFor } from './view'

const T0 = 1_000_000

function ok(state: RoomState, event: GameEvent): RoomState {
  const result = reduce(state, event)
  expect(result.rejection).toBeUndefined()
  return result.state
}

function lobby(count: number): RoomState {
  let state = createRoom('ACDF')
  for (let i = 0; i < count; i++) {
    state = ok(state, {
      type: 'JOIN',
      playerId: `p${i}`,
      secret: `s${i}`,
      name: `P${i}`,
      avatarId: AVATARS[i]!.id,
      now: T0 + i,
    })
  }
  return state
}

const started = (count: number): RoomState =>
  ok(lobby(count), { type: 'START', playerId: 'p0', now: T0 })

function fillMadlibs(state: RoomState): RoomState {
  for (const { id, playerId } of state.madlibs) {
    const text = `${playerId}-${id}`
    state = ok(state, { type: 'ANSWER', playerId, taskId: id, text, now: T0 })
  }
  return state
}

function fillAnswers(state: RoomState): RoomState {
  for (const matchup of state.matchups) {
    for (const { playerId } of matchup.entries) {
      state = ok(state, {
        type: 'ANSWER',
        playerId,
        taskId: matchup.id,
        text: `${playerId} on ${matchup.id}`,
        now: T0,
      })
    }
  }
  return state
}

function readIt(state: RoomState): RoomState {
  const { id, readerId } = currentMatchup(state)!
  return ok(state, { type: 'READ', playerId: readerId!, matchupId: id, now: T0 })
}

function everyoneVotes(state: RoomState, side: Side): RoomState {
  const { id } = currentMatchup(state)!
  for (const playerId of pendingPlayers(state)) {
    state = ok(state, { type: 'VOTE', playerId, matchupId: id, side, now: T0 })
  }
  return state
}

const expire = (state: RoomState): RoomState =>
  ok(state, { type: 'TICK', now: state.deadline! })

describe('starting', () => {
  it('needs three, so there is somebody outside each pair', () => {
    expect(reduce(lobby(2), { type: 'START', playerId: 'p0', now: T0 }).rejection).toBeDefined()
    expect(started(3).phase).toBe('madlibs')
  })

  it('is for the host, or the shared screen', () => {
    expect(reduce(lobby(3), { type: 'START', playerId: 'p1', now: T0 }).rejection).toBeDefined()
    expect(ok(lobby(3), { type: 'START', playerId: null, now: T0 }).phase).toBe('madlibs')
  })

  it('hands the lead to whoever plays on the host device, however late', () => {
    const state = ok(lobby(2), {
      type: 'JOIN',
      playerId: 'host',
      secret: 's',
      name: 'Host',
      avatarId: AVATARS[7]!.id,
      isHost: true,
      now: T0,
    })
    expect(state.leaderId).toBe('host')
  })

  it('deals everyone five different blanks', () => {
    const state = started(8)
    expect(new Set(state.madlibs.map((m) => m.prompt)).size).toBe(8 * MADLIBS_PER_PLAYER)
    for (const { id } of state.players) {
      expect(state.madlibs.filter((m) => m.playerId === id)).toHaveLength(MADLIBS_PER_PLAYER)
    }
  })
})

describe('dealing a round', () => {
  it.each([3, 4, 5, 6, 7, 8])('is fair with %i players, in every round', (count) => {
    let state = fillMadlibs(started(count))
    const seen: string[] = []

    for (let round = 0; round < 3; round++) {
      expect(state.phase).toBe('answering')
      expect(state.roundIndex).toBe(round)
      expect(state.matchups).toHaveLength(count)

      for (const { id } of state.players) {
        expect(state.matchups.filter((m) => sideOf(m, id) !== null)).toHaveLength(2)
        expect(state.matchups.filter((m) => m.readerId === id)).toHaveLength(1)
      }
      for (const matchup of state.matchups) {
        const source = state.madlibs.find((m) => m.id === matchup.madlibId)!
        expect(matchup.words[1]).toBe(source.answer)
        expect(sideOf(matchup, source.playerId)).toBeNull()
        expect(matchup.readerId).toBe(source.playerId)
        expect(matchup.entries[0].playerId).not.toBe(matchup.entries[1].playerId)
        seen.push(...matchup.words)
      }

      state = fillAnswers(state)
      for (let i = 0; i < count; i++) state = expire(everyoneVotes(readIt(state), 0))
      if (round < 2) {
        expect(state.phase).toBe('roundScores')
        state = ok(state, { type: 'TICK', now: T0 + REVEAL_MS + SCORES_MS })
      }
    }

    expect(state.phase).toBe('finalResults')
    expect(new Set(seen).size).toBe(seen.length)
  })

  it('falls back on our own words when nobody filled anything in', () => {
    const state = expire(started(3))
    expect(state.phase).toBe('answering')
    for (const matchup of state.matchups) {
      expect(matchup.madlibId).toBeNull()
      expect(matchup.words[0]).not.toBe(matchup.words[1])
    }
  })
})

describe('a head-to-head', () => {
  const reading = (count = 4): RoomState => fillAnswers(fillMadlibs(started(count)))

  it('shows the answers to its reader alone until they are read', () => {
    const state = reading()
    const { readerId } = currentMatchup(state)!
    expect(viewFor(state, readerId).matchup!.answers).toBeDefined()
    expect(viewFor(state, null).matchup!.answers).toBeUndefined()
    for (const { id } of state.players.filter((p) => p.id !== readerId)) {
      expect(viewFor(state, id).matchup!.answers).toBeUndefined()
    }
  })

  it('waits for the reader, and only the reader', () => {
    const state = reading()
    const { id, readerId } = currentMatchup(state)!
    const other = state.players.find((p) => p.id !== readerId)!.id
    expect(
      reduce(state, { type: 'READ', playerId: other, matchupId: id, now: T0 }).rejection,
    ).toBeDefined()
    expect(ok(state, { type: 'TICK', now: T0 + READ_MS - 1 }).phase).toBe('reading')
    expect(ok(state, { type: 'TICK', now: T0 + READ_MS }).phase).toBe('voting')
  })

  it('finds another reader, outside the pair, if theirs leaves', () => {
    let state = reading()
    const { readerId } = currentMatchup(state)!
    state = ok(state, { type: 'DISCONNECT', playerId: readerId! })
    const matchup = currentMatchup(state)!
    expect(matchup.readerId).not.toBe(readerId)
    expect(sideOf(matchup, matchup.readerId!)).toBeNull()
  })

  it('keeps authors off the wire until the reveal', () => {
    let state = readIt(reading())
    for (const { id } of state.players) expect(viewFor(state, id).matchup!.reveal).toBeUndefined()
    state = everyoneVotes(state, 1)
    expect(state.phase).toBe('reveal')
    expect(viewFor(state, 'p0').matchup!.reveal!.sides[1].won).toBe(true)
  })

  it('refuses votes from the pair, and votes meant for another matchup', () => {
    const state = readIt(reading())
    const matchup = currentMatchup(state)!
    const vote = { type: 'VOTE', side: 0, now: T0 } as const
    expect(
      reduce(state, { ...vote, playerId: matchup.entries[1].playerId, matchupId: matchup.id })
        .rejection,
    ).toBeDefined()
    expect(
      reduce(state, { ...vote, playerId: matchup.readerId!, matchupId: 'nope' }).rejection,
    ).toBeDefined()
  })

  it('keeps the first vote when a button is tapped twice', () => {
    let state = readIt(reading())
    const { id, readerId } = currentMatchup(state)!
    const vote = { type: 'VOTE', playerId: readerId!, matchupId: id, now: T0 } as const
    state = ok(state, { ...vote, side: 0 })
    expect(reduce(state, { ...vote, side: 1 }).rejection).toBeDefined()
    expect(currentMatchup(state)!.votes[readerId!]).toBe(0)
  })

  it('has no thumbs while voting is open, nor on an answer you voted for', () => {
    let state = readIt(reading())
    const { id, readerId } = currentMatchup(state)!
    const thumb = { type: 'THUMB', playerId: readerId!, matchupId: id, on: true } as const
    expect(reduce(state, { ...thumb, side: 1 }).rejection).toBeDefined()
    state = everyoneVotes(state, 0)
    expect(reduce(state, { ...thumb, side: 0 }).rejection).toBeDefined()
    expect(reduce(state, { ...thumb, side: 1 }).rejection).toBeUndefined()
  })

  it('takes a thumb from the opponent but not the author, and takes it back', () => {
    let state = everyoneVotes(readIt(reading()), 1)
    const { id, entries } = currentMatchup(state)!
    const thumb = { type: 'THUMB', matchupId: id, side: 0 } as const
    expect(reduce(state, { ...thumb, playerId: entries[0].playerId, on: true }).rejection).toBeDefined()

    state = ok(state, { ...thumb, playerId: entries[1].playerId, on: true })
    state = ok(state, { ...thumb, playerId: entries[1].playerId, on: true })
    expect(tallyMatchup(currentMatchup(state)!, 0)[0].thumbs).toBe(1)
    state = ok(state, { ...thumb, playerId: entries[1].playerId, on: false })
    expect(tallyMatchup(currentMatchup(state)!, 0)[0].thumbs).toBe(0)
  })

  it('banks votes, bonus and a thumb given during the reveal', () => {
    let state = everyoneVotes(readIt(reading()), 0)
    const { id, entries } = currentMatchup(state)!
    state = ok(state, { type: 'THUMB', playerId: entries[1].playerId, matchupId: id, side: 0, on: true })
    state = expire(state)
    const score = (who: string) => state.players.find((p) => p.id === who)!.score
    expect(score(entries[0].playerId)).toBe(2 * 100 + 50 + 25)
    expect(score(entries[1].playerId)).toBe(0)
  })

  it('is worth more each round', () => {
    const matchup = currentMatchup(everyoneVotes(readIt(reading()), 0))!
    const [first, , third] = [0, 1, 2].map((round) => tallyMatchup(matchup, round)[0].points)
    expect(third).toBe(first! * 3)
  })

  it('goes straight to the reveal when only one of them answered', () => {
    let state = fillMadlibs(started(3))
    const first = state.matchups[0]!
    state = ok(state, {
      type: 'ANSWER',
      playerId: first.entries[1].playerId,
      taskId: first.id,
      text: 'just me',
      now: T0,
    })
    state = expire(state)
    expect(state.phase).toBe('reveal')
    expect(viewFor(state, 'p0').matchup!.reveal!.sides.map((s) => s.won)).toEqual([false, true])

    // Nobody wrote anything for the other two, so they are not shown at all.
    expect(expire(state).phase).toBe('roundScores')
  })
})

describe('time and absence', () => {
  it('lets votes run out', () => {
    const state = readIt(fillAnswers(fillMadlibs(started(3))))
    expect(ok(state, { type: 'TICK', now: T0 + VOTE_MS }).phase).toBe('reveal')
  })

  it('does not race ahead when everyone drops at once', () => {
    let state = started(3)
    for (const { id } of state.players) state = ok(state, { type: 'DISCONNECT', playerId: id })
    expect(ok(state, { type: 'TICK', now: T0 + 1 }).phase).toBe('madlibs')
  })

  it('clears scores but keeps the room when played again', () => {
    const over: RoomState = { ...started(3), phase: 'finalResults', deadline: null }
    const state = ok(over, { type: 'RESTART', playerId: 'p0' })
    expect(state.phase).toBe('lobby')
    expect(state.roomCode).toBe('ACDF')
    expect(state.players.every((p) => p.score === 0)).toBe(true)
  })
})

describe('icons', () => {
  const joining = (playerId: string, avatarId: string): GameEvent => ({
    type: 'JOIN',
    playerId,
    secret: `s${playerId.slice(1)}`,
    name: playerId,
    avatarId,
    now: T0,
  })

  it('go to whoever asks first', () => {
    const state = lobby(2)
    const result = reduce(state, joining('p9', AVATARS[0]!.id))
    expect(result.rejection?.code).toBe('avatar-taken')
    expect(result.state).toBe(state)
    expect(ok(state, joining('p9', AVATARS[2]!.id)).players).toHaveLength(3)
  })

  it('are free again once their owner leaves the lobby', () => {
    const state = ok(lobby(2), { type: 'DISCONNECT', playerId: 'p0' })
    expect(ok(state, joining('p9', AVATARS[0]!.id)).players).toHaveLength(2)
  })

  it('stay with a player who drops mid-game, and never cost anyone a seat', () => {
    const away = ok(started(3), { type: 'DISCONNECT', playerId: 'p0' })
    // p1 comes back asking for the icon p0 still has.
    const { players } = ok(away, joining('p1', AVATARS[0]!.id))
    expect(players.map((p) => p.avatarId)).toEqual(AVATARS.slice(0, 3).map((a) => a.id))
  })

  it('are enough for a full room', () => {
    expect(AVATARS.length).toBeGreaterThanOrEqual(MAX_PLAYERS)
  })
})

describe('drawing', () => {
  it('is for players who have finished, while others are writing', () => {
    let state = started(3)
    expect(mayDraw(state, 'p0')).toBe(false)
    for (const { id, playerId } of state.madlibs.filter((m) => m.playerId === 'p0')) {
      state = ok(state, { type: 'ANSWER', playerId, taskId: id, text: 'x', now: T0 })
    }
    expect(mayDraw(state, 'p0')).toBe(true)
    expect(mayDraw(state, 'p1')).toBe(false)
    expect(mayDraw(lobby(3), 'p0')).toBe(false)
  })
})
