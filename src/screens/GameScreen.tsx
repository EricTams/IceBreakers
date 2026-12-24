import { useEffect, useRef, useState } from 'react'

import type { ClientRoom } from '../client/useClientRoom'
import type { Doodle } from '../shared/doodle'
import type { Phase } from '../shared/gameState'
import type { RoomView } from '../shared/view'
import { HeadToHead } from './HeadToHead'
import { FinalScreen, RoundScoresScreen } from './Scores'
import { WaitingScreen } from './WaitingScreen'
import { WritingScreen } from './WritingScreen'

export type PlayerActions = Pick<ClientRoom, 'answer' | 'read' | 'vote' | 'thumb' | 'draw' | 'restart'>

interface Props {
  view: RoomView
  clockOffset: number
  /** What everyone who has finished writing is drawing. */
  doodle: Doodle
  /** Absent on the shared screen, which watches and never plays. */
  actions?: PlayerActions
  /** The shared screen's one button. */
  onRestart?(): void
}

/** Long enough for a finger that was drawing to notice the screen has changed. */
const TAP_GUARD_MS = 1000
/** Someone still tapping has not noticed yet, so wait for a gap this long. */
const TAP_QUIET_MS = 600
/** But never keep anyone from their buttons for longer than this. */
const TAP_GUARD_MAX_MS = 3000

const isWriting = (phase: Phase): boolean => phase === 'madlibs' || phase === 'answering'

/**
 * The writing ends when somebody else finishes, so the next screen arrives
 * under fingers still busy drawing. Until they stop, nothing on it can be
 * pressed.
 */
export function GameScreen(props: Props) {
  const { phase } = props.view
  const [shown, setShown] = useState(phase)
  const [guarded, setGuarded] = useState(false)
  // During the render, so the new screen is never there without its guard.
  if (shown !== phase) {
    setShown(phase)
    setGuarded(isWriting(shown))
  }

  const lastTap = useRef(0)
  useEffect(() => {
    if (!guarded) return
    const start = Date.now()
    lastTap.current = 0
    const timer = setInterval(() => {
      const now = Date.now()
      const settled = now - start >= TAP_GUARD_MS && now - lastTap.current >= TAP_QUIET_MS
      if (settled || now - start >= TAP_GUARD_MAX_MS) setGuarded(false)
    }, 50)
    return () => clearInterval(timer)
  }, [guarded, phase])

  return (
    <>
      <PhaseScreen {...props} />
      {guarded && props.actions && (
        <div className="tapguard" onPointerDown={() => (lastTap.current = Date.now())} />
      )}
    </>
  )
}

/**
 * Everything after the lobby, for phones and the shared screen alike. They
 * differ only in what the host put in the view and in whether there is anyone
 * here to press things.
 */
function PhaseScreen({ view, clockOffset, doodle, actions, onRestart }: Props) {
  switch (view.phase) {
    case 'madlibs':
    case 'answering':
      return actions && view.tasks && view.tasks.length > 0 ? (
        // Keyed so last round's drafts are not still in the boxes.
        <WritingScreen
          key={`${view.phase}${view.roundIndex}`}
          view={view}
          tasks={view.tasks}
          clockOffset={clockOffset}
          doodle={doodle}
          onAnswer={actions.answer}
          onDraw={actions.draw}
        />
      ) : (
        <WaitingScreen
          view={view}
          clockOffset={clockOffset}
          doodle={doodle}
          onDraw={actions?.draw}
        />
      )

    case 'reading':
    case 'voting':
    case 'reveal':
      return view.matchup ? (
        <HeadToHead
          view={view}
          matchup={view.matchup}
          clockOffset={clockOffset}
          actions={actions}
        />
      ) : null

    case 'roundScores':
      return <RoundScoresScreen view={view} clockOffset={clockOffset} />

    case 'finalResults':
      return <FinalScreen view={view} onRestart={actions?.restart ?? onRestart} />

    case 'lobby':
      return null
  }
}
