import { Countdown } from '../shared/Countdown'
import type { Side } from '../shared/gameState'
import type { MatchupView, RoomView } from '../shared/view'
import type { PlayerActions } from './GameScreen'
import { PlayerBadge } from './PlayerBadge'
import { WordPair } from './WritingScreen'

interface Props {
  view: RoomView
  matchup: MatchupView
  clockOffset: number
  actions?: PlayerActions | undefined
}

/** One pair of words from the reading of it to who wrote what. */
export function HeadToHead({ view, matchup, clockOffset, actions }: Props) {
  const reader = view.players.find((player) => player.id === matchup.readerId)
  const youRead = view.you !== null && matchup.readerId === view.you

  if (view.phase === 'reading') {
    return youRead && matchup.answers ? (
      <ReadAloud matchup={matchup} onRead={() => actions?.read(matchup.id)} />
    ) : (
      <div className="screen screen--center">
        <Progress view={view} matchup={matchup} />
        <WordPair words={matchup.words} />
        <PlayerBadge player={reader} />
        <p className="tagline">is reading this one out. Listen up!</p>
      </div>
    )
  }

  return (
    <div className="screen duel">
      <header className="row">
        <Progress view={view} matchup={matchup} />
        <div className="spacer" />
        <Countdown deadline={view.deadline} clockOffset={clockOffset} />
      </header>

      <WordPair words={matchup.words} />
      <p className="duel__hint">{hint(view, matchup)}</p>

      <div className="duel__answers">
        <Answer side={0} view={view} matchup={matchup} actions={actions} />
        <Answer side={1} view={view} matchup={matchup} actions={actions} />
      </div>

      {matchup.reveal?.source && (
        <p className="muted duel__source">
          “{matchup.words[1]}” was{' '}
          {view.players.find((p) => p.id === matchup.reveal!.source!.playerId)?.name ?? 'someone'}
          ’s answer to: {matchup.reveal.source.prompt}
        </p>
      )}
    </div>
  )
}

function Progress({ view, matchup }: { view: RoomView; matchup: MatchupView }) {
  return (
    <p className="eyebrow">
      Round {view.roundIndex + 1} · {matchup.index + 1} of {matchup.total}
    </p>
  )
}

function ReadAloud({ matchup, onRead }: { matchup: MatchupView; onRead(): void }) {
  return (
    <div className="screen screen--center">
      <p className="readout__cue">Read this out loud</p>
      <p className="readout">
        What connects <strong>{matchup.words[0]}</strong> and <strong>{matchup.words[1]}</strong>?
      </p>
      <p className="readout">
        Is it <em>{matchup.answers![0]}</em> or <em>{matchup.answers![1]}</em>?
      </p>
      <p className="readout">Vote now!</p>
      <button type="button" className="btn btn--wide readout__done" onClick={onRead}>
        I read it
      </button>
    </div>
  )
}

function hint(view: RoomView, matchup: MatchupView): string {
  if (view.phase === 'reveal') {
    const { sides } = matchup.reveal!
    if (matchup.answers!.includes(null)) return 'Wins by default!'
    if (sides[0].won || sides[1].won) return 'The votes are in!'
    return sides[0].voters.length > 0 ? 'It’s a tie!' : 'Nobody voted!'
  }
  if (view.you === null) return 'Vote on your phone!'
  if (matchup.yourSide !== null) return 'You’re in this one. Look innocent.'
  return matchup.yourVote === null ? 'Tap the best link.' : 'Tap the other to change your vote.'
}

function Answer({
  side,
  view,
  matchup,
  actions,
}: {
  side: Side
  view: RoomView
  matchup: MatchupView
  actions?: PlayerActions | undefined
}) {
  const text = matchup.answers?.[side] ?? null
  const reveal = matchup.reveal?.sides[side]
  const yours = matchup.yourSide === side
  const canVote =
    actions !== undefined && view.phase === 'voting' && matchup.yourSide === null && text !== null
  const thumbed = matchup.yourThumbs.includes(side)
  const nameOf = (id: string): string => view.players.find((p) => p.id === id)?.name ?? 'Someone'

  const classes = [
    'answer',
    matchup.yourVote === side ? 'answer--picked' : '',
    reveal?.won ? 'answer--won' : '',
    // Neither lost a tie, so neither is dimmed.
    matchup.reveal?.sides[side === 0 ? 1 : 0].won ? 'answer--lost' : '',
  ]

  return (
    <div className={classes.filter(Boolean).join(' ')}>
      <button
        type="button"
        className="answer__vote"
        disabled={!canVote}
        aria-pressed={matchup.yourVote === side}
        onClick={() => actions?.vote(matchup.id, side)}
      >
        {text ?? <span className="muted">(no answer)</span>}
      </button>

      {reveal && (
        <div className="answer__result">
          <PlayerBadge player={view.players.find((p) => p.id === reveal.playerId)} />
          <strong className="answer__points">+{reveal.points}</strong>
          {reveal.voters.length > 0 && (
            <span className="muted">Votes: {reveal.voters.map(nameOf).join(', ')}</span>
          )}
          {reveal.thumbs > 0 && <span>👍 {reveal.thumbs}</span>}
        </div>
      )}

      {yours && !reveal && <span className="muted">This one is yours</span>}

      {actions && !yours && text !== null && (
        <button
          type="button"
          className={`thumb${thumbed ? ' thumb--on' : ''}`}
          aria-pressed={thumbed}
          aria-label="Thumbs up"
          onClick={() => actions.thumb(matchup.id, side, !thumbed)}
        >
          👍
        </button>
      )}
    </div>
  )
}
