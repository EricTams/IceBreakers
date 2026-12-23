import { getAvatar } from '../shared/avatars'
import { Countdown } from '../shared/Countdown'
import type { PublicPlayer } from '../shared/gameState'
import type { RoomView } from '../shared/view'
import { PlayerBadge } from './PlayerBadge'

export function RoundScoresScreen({ view, clockOffset }: { view: RoomView; clockOffset: number }) {
  return (
    <div className="screen screen--center">
      <p className="eyebrow">
        After round {view.roundIndex + 1} of {view.totalRounds}
      </p>
      <h1 className="headline">Scores</h1>
      <Standings view={view} />
      <p className="tagline">Next round, everything is worth {view.roundIndex + 2}×.</p>
      <Countdown label="Next round in" deadline={view.deadline} clockOffset={clockOffset} />
    </div>
  )
}

export function FinalScreen({
  view,
  onRestart,
}: {
  view: RoomView
  onRestart?: (() => void) | undefined
}) {
  const best = Math.max(0, ...view.players.map((player) => player.score))
  const champions = view.players.filter((player) => player.score === best)

  return (
    <div className="screen screen--center">
      <p className="eyebrow">Final scores</p>
      <h1 className="headline">
        {champions.length === 1 ? `${champions[0]!.name} wins!` : 'It’s a tie!'}
      </h1>
      <div className="podium">
        {champions.map((player) => {
          const avatar = getAvatar(player.avatarId)
          return (
            <span
              key={player.id}
              className="playerchip__avatar playerchip__avatar--big"
              style={{ background: avatar.color }}
            >
              {avatar.glyph}
            </span>
          )
        })}
      </div>
      <Standings view={view} />
      {view.canRestart ? (
        <button type="button" className="btn" onClick={onRestart}>
          Play again
        </button>
      ) : (
        <p className="muted">The host can start another game.</p>
      )}
    </div>
  )
}

function Standings({ view }: { view: RoomView }) {
  const ranked = [...view.players].sort((a, b) => b.score - a.score)
  // Level scores share a place.
  const place = (player: PublicPlayer): number =>
    ranked.findIndex((other) => other.score === player.score) + 1

  return (
    <ol className="standings">
      {ranked.map((player) => (
        <li
          key={player.id}
          className={`standings__row${player.id === view.you ? ' standings__row--you' : ''}`}
        >
          <span className="standings__place">{place(player)}</span>
          <PlayerBadge player={player} />
          <span className="standings__score">{player.score}</span>
        </li>
      ))}
    </ol>
  )
}
