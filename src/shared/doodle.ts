/**
 * The canvas everyone who has finished writing draws on together: a square of
 * big pixels, each holding one player's ink or nothing.
 *
 * The host and every phone keep a copy. Each pixel remembers when it was
 * painted, and a newer one always beats an older one, whatever order they
 * arrive in. So every copy ends up the same, and a phone can show its own
 * strokes at once without waiting to hear back.
 */
/** Fits the space inside the drawn frame exactly, at six of its pixels each. */
export const CANVAS_SIZE = 58
export const CANVAS_CELLS = CANVAS_SIZE * CANVAS_SIZE

/** The most pixels one message may carry. Longer strokes go as several. */
export const MAX_DRAW_CELLS = 512

/** How often drawing is sent on, by phones and by the host. */
export const DRAW_EVERY_MS = 100

/** Normal, or the darker version. */
export type Shade = 0 | 1

/** Pixels painted together. `at` is on the host's clock. */
export interface Stroke {
  at: number
  /** Which player's colour, and which shade of it: see inkFor. 0 is bare. */
  ink: number
  cells: number[]
}

/** Told which pixels changed, or null for all of them. */
type Listener = (cells: number[] | null) => void

export type Doodle = ReturnType<typeof createDoodle>

export function createDoodle() {
  const inks = new Uint8Array(CANVAS_CELLS)
  const times = new Float64Array(CANVAS_CELLS)
  const listeners = new Set<Listener>()
  const tell: Listener = (cells) => listeners.forEach((listener) => listener(cells))

  return {
    inkAt: (cell: number): number => inks[cell] ?? 0,

    /** Paints what is newer than what is there, and returns those pixels. */
    paint({ at, ink, cells }: Stroke): number[] {
      const taken = cells.filter((cell) => {
        const was = times[cell]!
        // A dead heat goes to the higher ink, so every copy settles it alike.
        if (at < was || (at === was && ink <= inks[cell]!)) return false
        times[cell] = at
        inks[cell] = ink
        return true
      })
      if (taken.length > 0) tell(taken)
      return taken
    },

    /**
     * Replaces the lot. The pixels count as old, because anything the host
     * sends after a copy of the canvas is newer than what was in it.
     */
    load(encoded: string): void {
      times.fill(0)
      for (let cell = 0; cell < CANVAS_CELLS; cell++) {
        const ink = encoded.charCodeAt(cell) - BARE
        inks[cell] = ink > 0 ? ink : 0
      }
      tell(null)
    },

    /** One character per pixel. */
    encode: (): string => String.fromCharCode(...inks.map((ink) => ink + BARE)),

    subscribe(listener: Listener): () => void {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}

/** Character code of a bare pixel. Inks follow it, all plain text in JSON. */
const BARE = 48

/**
 * The pixels on a straight line between two, so a fast finger leaves a line
 * rather than a trail of dots. Either end may be off the canvas.
 */
export function lineCells(x0: number, y0: number, x1: number, y1: number): number[] {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
  const cells: number[] = []
  for (let step = 0; step <= steps; step++) {
    const along = steps === 0 ? 0 : step / steps
    const x = Math.round(x0 + (x1 - x0) * along)
    const y = Math.round(y0 + (y1 - y0) * along)
    if (x >= 0 && x < CANVAS_SIZE && y >= 0 && y < CANVAS_SIZE) cells.push(y * CANVAS_SIZE + x)
  }
  return cells
}
