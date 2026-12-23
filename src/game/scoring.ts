import type { Matchup, PlayerId, Side } from '../shared/gameState'

/** Round one's values. Each later round multiplies them by its number. */
export const POINTS_PER_VOTE = 100
/** Rewards winning the head-to-head outright, on top of the votes themselves. */
export const WINNER_BONUS = 50
/** A thumbs up is applause: worth having, never worth more than a vote. */
export const POINTS_PER_THUMB = 25

export interface SideResult {
  votes: number
  thumbs: number
  points: number
  won: boolean
}

export function tallyMatchup(matchup: Matchup, roundIndex: number): [SideResult, SideResult] {
  const multiplier = roundIndex + 1
  const votes = ([0, 1] as const).map(
    (side) => Object.values(matchup.votes).filter((vote) => vote === side).length,
  ) as [number, number]

  const result = (side: Side): SideResult => {
    const other: Side = side === 0 ? 1 : 0
    const answered = matchup.entries[side].text !== null
    const thumbs = Object.values(matchup.thumbs).filter((sides) => sides.includes(side)).length
    // An opponent who wrote nothing forfeits, since that pair is never voted on.
    const won = answered && (matchup.entries[other].text === null || votes[side] > votes[other])
    return {
      votes: votes[side],
      thumbs,
      won,
      points:
        multiplier *
        (votes[side] * POINTS_PER_VOTE +
          thumbs * POINTS_PER_THUMB +
          (won ? WINNER_BONUS : 0)),
    }
  }

  return [result(0), result(1)]
}

export function pointsByPlayer(matchup: Matchup, roundIndex: number): Record<PlayerId, number> {
  const [a, b] = tallyMatchup(matchup, roundIndex)
  return {
    [matchup.entries[0].playerId]: a.points,
    [matchup.entries[1].playerId]: b.points,
  }
}
