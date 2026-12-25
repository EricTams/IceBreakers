import { type CSSProperties, useState } from 'react'

const PIECES = 60
/** Squares in assets/confetti.png, side by side. */
const COLORS = 6

const between = (min: number, max: number): number => min + Math.random() * (max - min)

/** One piece's own way down, so that no two fall together. */
function piece(index: number): CSSProperties {
  const fall = between(5, 10)
  return {
    '--color': index % COLORS,
    '--left': `${between(0, 100)}%`,
    '--size': `${between(8, 16)}px`,
    '--fall': `${fall}s`,
    // Within one fall, so they start from the top and keep coming evenly.
    '--delay': `${between(0, fall)}s`,
    '--sway': `${between(12, 45)}px`,
    '--flutter': `${between(0.8, 1.8)}s`,
    '--spin': `${between(-180, 180)}deg`,
  } as CSSProperties
}

/** Falls over the whole screen for as long as it is up, and never takes a tap. */
export function Confetti() {
  // Once, or every score that arrived would throw the pieces somewhere new.
  const [pieces] = useState(() => Array.from({ length: PIECES }, (_, index) => piece(index)))

  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((style, index) => (
        <span key={index} className="confetti__fall" style={style}>
          <span className="confetti__piece" />
        </span>
      ))}
    </div>
  )
}
