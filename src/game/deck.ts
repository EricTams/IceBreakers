/** Fisher-Yates over a copy. */
export function shuffle<T>(source: readonly T[]): T[] {
  const pool = [...source]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
  }
  return pool
}

/**
 * Takes `count` from the front of the pool, reshuffling the full list in
 * behind it if the pool is short. Pools outlive a restart, so a second game
 * carries on through the deck rather than repeating the first.
 */
export function draw<T>(
  pool: readonly T[],
  source: readonly T[],
  count: number,
): { drawn: T[]; rest: T[] } {
  let stock = [...pool]
  while (stock.length < count) {
    stock = [...stock, ...shuffle(source.filter((item) => !stock.includes(item)))]
    // A list smaller than one deal has to repeat itself.
    if (stock.length < count) stock = [...stock, ...shuffle(source)]
  }
  return { drawn: stock.slice(0, count), rest: stock.slice(count) }
}
