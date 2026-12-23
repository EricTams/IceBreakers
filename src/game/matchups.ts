import type { Madlib, Matchup, PlayerId } from '../shared/gameState'
import { shuffle } from './deck'

/**
 * Deals one round.
 *
 * Players sit in a shuffled ring, and each seat supplies one head-to-head: the
 * player there gives the word and reads it out, and the next two along play
 * it. So everyone answers exactly twice and reads exactly once, and nobody can
 * be dealt their own word — which holds from three players up.
 */
export function dealRound(
  playerIds: readonly PlayerId[],
  madlibs: readonly Madlib[],
  houseWords: readonly string[],
  roundIndex: number,
): { matchups: Matchup[]; madlibs: Madlib[] } {
  const ring = shuffle(playerIds)
  const used = new Set<string>()

  const matchups = ring.map((supplier, seat): Matchup => {
    const pair = shuffle([ring[(seat + 1) % ring.length]!, ring[(seat + 2) % ring.length]!])
    const madlib = pickMadlib(
      madlibs.filter((entry) => !used.has(entry.id)),
      supplier,
      pair,
    )
    if (madlib) used.add(madlib.id)

    return {
      id: `r${roundIndex}m${seat}`,
      words: [houseWords[seat * 2]!, madlib?.answer ?? houseWords[seat * 2 + 1]!],
      madlibId: madlib?.id ?? null,
      readerId: madlib?.playerId ?? supplier,
      entries: [
        { playerId: pair[0]!, text: null },
        { playerId: pair[1]!, text: null },
      ],
      votes: {},
      thumbs: {},
    }
  })

  return {
    matchups,
    madlibs: madlibs.map((entry) => (used.has(entry.id) ? { ...entry, used: true } : entry)),
  }
}

/**
 * The supplier's own madlib, or failing that one from whoever has most to
 * spare. Never one written by either player who has to answer it.
 */
function pickMadlib(
  madlibs: readonly Madlib[],
  supplier: PlayerId,
  pair: readonly PlayerId[],
): Madlib | null {
  const free = shuffle(
    madlibs.filter(
      (entry) => entry.answer !== null && !entry.used && !pair.includes(entry.playerId),
    ),
  )
  const own = free.find((entry) => entry.playerId === supplier)
  if (own) return own

  const spare = (id: PlayerId): number => free.filter((entry) => entry.playerId === id).length
  return free.sort((a, b) => spare(b.playerId) - spare(a.playerId))[0] ?? null
}
