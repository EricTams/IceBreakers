import { Countdown } from '../shared/Countdown'
import type { RoomView } from '../shared/view'
import { PlayerBadge } from '../shared/PlayerBadge'

/** Heads-down time: on the shared screen, or on a phone that has finished. */
export function WaitingScreen({ view, clockOffset }: { view: RoomView; clockOffset: number }) {
  const waiting = view.players.filter((player) => view.waitingOn.includes(player.id))
  const madlibs = view.phase === 'madlibs'
  // Dealt in and not being waited for: this player has nothing left to do.
  const done = view.you !== null && !view.waitingOn.includes(view.you)

  return (
    <div className="screen screen--center">
      <p className="eyebrow">
        {madlibs ? 'Before we start' : `Round ${view.roundIndex + 1} of ${view.totalRounds}`}
      </p>
      <h1 className="headline">
        {done ? 'You’re done!' : madlibs ? 'Fill in the blanks' : 'What connects them?'}
      </h1>
      <p className="tagline">
        {done
          ? 'Nothing to do until the others finish.'
          : madlibs
            ? 'Answer the five questions on your phone.'
            : 'On your phone: link each pair with a word or a short phrase.'}
      </p>
      {!madlibs && view.roundIndex > 0 && (
        <p className="muted">Everything is worth {view.roundIndex + 1}× this round.</p>
      )}
      <Countdown deadline={view.deadline} clockOffset={clockOffset} className="countdown--huge" />
      {waiting.length > 0 && (
        <>
          <p className="muted">Still writing</p>
          <div className="badges">
            {waiting.map((player) => (
              <PlayerBadge key={player.id} player={player} scale={2} stacked />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
