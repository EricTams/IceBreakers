import { describe, expect, it } from 'vitest'

import type { Phase } from '../shared/gameState'
import type { RevealedSide, RoomView } from '../shared/view'
import { cueBetween, isRunningOut } from './cues'

const NOW = 1_000_000

function view(phase: Phase, extra: Partial<RoomView> = {}): RoomView {
  return {
    phase,
    roomCode: 'ABCD',
    players: [],
    you: 'me',
    roundIndex: 0,
    totalRounds: 3,
    canStart: false,
    canRestart: false,
    deadline: null,
    waitingOn: [],
    ...extra,
  }
}

function side(voters: string[], thumbs = 0, points = voters.length * 100): RevealedSide {
  return { playerId: 'x', voters, thumbs, points, won: false }
}

function reveal(a: RevealedSide, b: RevealedSide, id = 'm0'): RoomView {
  return view('reveal', {
    matchup: {
      id,
      index: 0,
      total: 3,
      words: ['a', 'b'],
      readerId: null,
      yourSide: null,
      yourVote: null,
      yourThumbs: [],
      reveal: { sides: [a, b], source: null },
    },
  })
}

describe('cueBetween', () => {
  it('is silent on arriving, whatever is going on', () => {
    expect(cueBetween(null, view('finalResults'))).toBe(null)
  })

  it('marks a new screen, and not an update to the same one', () => {
    expect(cueBetween(view('lobby'), view('madlibs'))).toBe('screen')
    expect(cueBetween(view('madlibs'), view('madlibs', { waitingOn: ['x'] }))).toBe(null)
  })

  it('plays points on a split vote', () => {
    expect(cueBetween(view('voting'), reveal(side(['p', 'q']), side(['r'])))).toBe('points')
  })

  it('plays unanimous when every vote is for one answer, whatever the thumbs', () => {
    expect(cueBetween(view('voting'), reveal(side(['p', 'q']), side([], 2, 50)))).toBe('unanimous')
    expect(cueBetween(view('voting'), reveal(side([]), side(['p'])))).toBe('unanimous')
  })

  it('does not call a win by default unanimous', () => {
    expect(cueBetween(view('answering'), reveal(side([], 0, 50), side([])))).toBe('points')
  })

  it('has no points to play when nobody voted', () => {
    expect(cueBetween(view('voting'), reveal(side([]), side([])))).toBe('screen')
  })

  it('plays points for a thumb given, not for one taken back', () => {
    const without = reveal(side(['p']), side(['q']))
    const withOne = reveal(side(['p'], 1), side(['q']))
    expect(cueBetween(without, withOne)).toBe('points')
    expect(cueBetween(withOne, without)).toBe(null)
  })

  it('tells one reveal from the next', () => {
    const first = reveal(side([], 0, 50), side([]), 'm0')
    const second = reveal(side([], 0, 50), side([]), 'm1')
    expect(cueBetween(first, second)).toBe('points')
  })

  it('plays the win once somebody has scored', () => {
    const players = [
      { id: 'me', name: 'Me', avatarId: 'cat', connected: true, score: 100, isLeader: true },
    ]
    expect(cueBetween(view('reveal'), view('finalResults', { players }))).toBe('win')
    expect(cueBetween(view('reveal'), view('finalResults'))).toBe('screen')
  })
})

describe('isRunningOut', () => {
  const owing = { deadline: NOW + 10_000, waitingOn: ['me'] }

  it('covers the last ten seconds, and stops at zero', () => {
    expect(isRunningOut(view('answering', owing), 0, NOW - 1)).toBe(false)
    expect(isRunningOut(view('answering', owing), 0, NOW)).toBe(true)
    expect(isRunningOut(view('answering', owing), 0, NOW + 10_000)).toBe(false)
  })

  it('goes by the host clock', () => {
    expect(isRunningOut(view('answering', owing), 5_000, NOW - 5_000)).toBe(true)
  })

  it('is only for a player who has not submitted', () => {
    expect(isRunningOut(view('voting', { ...owing, waitingOn: ['x'] }), 0, NOW)).toBe(false)
    expect(isRunningOut(view('voting', { ...owing, you: null }), 0, NOW)).toBe(false)
  })

  it('leaves the reading alone', () => {
    expect(isRunningOut(view('reading', owing), 0, NOW)).toBe(false)
  })
})
