import { useEffect, useRef, useState } from 'react'

import type { RoomView } from '../shared/view'
import { cueBetween, isRunningOut } from './cues'
import { playCue, setLooping } from './player'

/**
 * What this device hears. Keep it mounted from the lobby on: it goes by what
 * changed, so it has to have seen the screen before.
 */
export function GameSounds({ view, clockOffset }: { view: RoomView; clockOffset: number }) {
  const before = useRef<RoomView | null>(null)
  useEffect(() => {
    const cue = cueBetween(before.current, view)
    if (cue) void playCue(cue)
    before.current = view
  }, [view])

  // Kept apart from the timer, which starts over with every ping: the loop
  // must not.
  const [runningOut, setRunningOut] = useState(false)
  useEffect(() => {
    const check = () => setRunningOut(isRunningOut(view, clockOffset, Date.now()))
    check()
    const timer = setInterval(check, 250)
    return () => clearInterval(timer)
  }, [view, clockOffset])

  useEffect(() => {
    if (!runningOut) return
    setLooping(true)
    return () => setLooping(false)
  }, [runningOut])

  return null
}
