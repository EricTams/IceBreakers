import { Countdown } from '../shared/Countdown'
import type { RoomView } from '../shared/view'
import { PlayerBadge } from './PlayerBadge'

/** Heads-down time: on the shared screen, or on a phone that has finished. */
export function WaitingScreen({ view, clockOffset }: { view: RoomView; clockOffset: number }) {
  const waiting = view.players.filter((player) => view.waitingOn.includes(player.id))
  const madlibs = view.phase === 'madlibs'

  return (
    <div className="screen screen--center">
      <p className="eyebrow">
        {madlibs ? 'Before we start' : `Round ${view.roundIndex + 1} of ${view.totalRounds}`}
      </p>
      <h1 className="headline">{madlibs ? 'Fill in the blanks' : 'What connects them?'}</h1>
      <p className="tagline">
        {madlibs
          ? 'Your answers become everyone else’s problem.'
          : view.roundIndex > 0
            ? `Everything is worth ${view.roundIndex + 1}× this round.`
            : 'Link your two words with a word or a short phrase.'}
      </p>
      <Countdown deadline={view.deadline} clockOffset={clockOffset} className="countdown--huge" />
      {waiting.length > 0 && (
        <>
          <p className="muted">Still writing</p>
          <div className="badges">
            {waiting.map((player) => (
              <PlayerBadge key={player.id} player={player} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
