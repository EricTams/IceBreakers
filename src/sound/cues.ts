import { LOW_TIME_MS } from '../shared/gameState'
import type { RoomView } from '../shared/view'

/** The sounds that play once. The low-time loop is on its own, below. */
export type Cue = 'screen' | 'points' | 'unanimous' | 'win'

/**
 * What to play when this device's view of the room goes from one to the other.
 * One sound at most: the screen change gives way to anything with more to say.
 */
export function cueBetween(before: RoomView | null, after: RoomView): Cue | null {
  // Just arrived, or reloaded mid-game: nothing has happened yet.
  if (!before) return null

  if (screenOf(before) === screenOf(after)) {
    return thumbsIn(after) > thumbsIn(before) ? 'points' : null
  }
  if (after.phase === 'finalResults') {
    // Goes with the confetti, which nobody gets for a game without a point.
    return after.players.some((player) => player.score > 0) ? 'win' : 'screen'
  }
  if (after.phase === 'reveal') {
    if (isUnanimous(after)) return 'unanimous'
    return sidesOf(after).some((side) => side.points > 0) ? 'points' : 'screen'
  }
  return 'screen'
}

/** Every vote for the same answer. Thumbs are not votes, and no votes is not a win. */
function isUnanimous(view: RoomView): boolean {
  return sidesOf(view).filter((side) => side.voters.length > 0).length === 1
}

/** Whether the clock is nearly out on something this device's player still owes. */
export function isRunningOut(view: RoomView, clockOffset: number, now: number): boolean {
  const { phase, you, deadline } = view
  if (phase !== 'madlibs' && phase !== 'answering' && phase !== 'voting') return false
  if (you === null || deadline === null || !view.waitingOn.includes(you)) return false
  const remaining = deadline - (now + clockOffset)
  return remaining > 0 && remaining <= LOW_TIME_MS
}

/** One pair can follow another without the phase changing, so the phase is not enough. */
function screenOf(view: RoomView): string {
  return `${view.phase} ${view.roundIndex} ${view.matchup?.id ?? ''}`
}

const sidesOf = (view: RoomView) => view.matchup?.reveal?.sides ?? []

const thumbsIn = (view: RoomView): number =>
  sidesOf(view).reduce((total, side) => total + side.thumbs, 0)
