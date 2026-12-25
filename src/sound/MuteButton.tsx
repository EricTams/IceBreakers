import { useSyncExternalStore } from 'react'

import { isMuted, setMuted, subscribeMuted } from './player'

/** This device only, and remembered for the next game. */
export function MuteButton() {
  const muted = useSyncExternalStore(subscribeMuted, isMuted)

  return (
    <button
      type="button"
      className="mutebtn"
      aria-label={muted ? 'Turn sound on' : 'Mute sound'}
      onClick={() => setMuted(!muted)}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  )
}
