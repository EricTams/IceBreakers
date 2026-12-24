import { Countdown } from '../shared/Countdown'
import { PlayerBadge } from '../shared/PlayerBadge'
import type { Doodle, Shade } from '../shared/doodle'
import type { RoomView } from '../shared/view'
import { DoodleCanvas } from './DoodleCanvas'

interface Props {
  view: RoomView
  clockOffset: number
  doodle: Doodle
  /** Absent on the shared screen. */
  onDraw?: ((cells: number[], shade: Shade) => void) | undefined
}

/**
 * Heads-down time: on the shared screen, or on a phone that has finished and
 * can draw with the others who have.
 */
export function WaitingScreen({ view, clockOffset, doodle, onDraw }: Props) {
  const waiting = view.players.filter((player) => view.waitingOn.includes(player.id))
  const me = view.players.find((player) => player.id === view.you)
  const madlibs = view.phase === 'madlibs'
  const shared = view.you === null
  // Dealt in and not being waited for: this player has nothing left to do.
  const done = !shared && !view.waitingOn.includes(view.you!)
  const canvas = shared || done

  return (
    <div
      className={`screen ${canvas ? `waiting${shared ? ' waiting--shared' : ''}` : 'screen--center'}`}
    >
      <div className="waiting__say">
        <p className="eyebrow">
          {madlibs ? 'Before we start' : `Round ${view.roundIndex + 1} of ${view.totalRounds}`}
          {done && !madlibs && view.roundIndex > 0 && ` · ${view.roundIndex + 1}× points`}
        </p>
        <h1 className="headline">
          {done ? 'You’re done!' : madlibs ? 'Fill in the blanks' : 'What connects them?'}
        </h1>
        <p className="tagline">
          {done
            ? 'Draw together while you wait.'
            : madlibs
              ? 'Answer the five questions on your phone.'
              : 'On your phone: link each pair with a word or a short phrase.'}
        </p>
        {shared && <p className="muted">Finished? Draw on your phone and it shows up here.</p>}
        {!done && !madlibs && view.roundIndex > 0 && (
          <p className="muted">Everything is worth {view.roundIndex + 1}× this round.</p>
        )}
        <Countdown
          deadline={view.deadline}
          clockOffset={clockOffset}
          {...(done ? {} : { className: 'countdown--huge' })}
        />
      </div>
      {canvas && (
        <DoodleCanvas doodle={doodle} avatarId={me?.avatarId} onDraw={done ? onDraw : undefined} />
      )}
      {waiting.length > 0 && (
        <div className="waiting__who">
          <p className="muted">Still writing</p>
          <div className="badges">
            {waiting.map((player) => (
              <PlayerBadge key={player.id} player={player} scale={canvas ? 1 : 2} stacked />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
