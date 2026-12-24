import type { ClientRoom } from '../client/useClientRoom'
import type { Doodle } from '../shared/doodle'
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

/**
 * Everything after the lobby, for phones and the shared screen alike. They
 * differ only in what the host put in the view and in whether there is anyone
 * here to press things.
 */
export function GameScreen({ view, clockOffset, doodle, actions, onRestart }: Props) {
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
