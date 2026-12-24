import { AvatarImage } from '../shared/AvatarImage'
import { Countdown } from '../shared/Countdown'
import type { PublicPlayer, Side } from '../shared/gameState'
import type { MatchupView, RoomView } from '../shared/view'
import type { PlayerActions } from './GameScreen'
import { PlayerBadge } from '../shared/PlayerBadge'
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
      <ReadAloud
        reader={reader}
        matchup={matchup}
        deadline={view.deadline}
        clockOffset={clockOffset}
        onRead={() => actions?.read(matchup.id)}
      />
    ) : (
      <div className="screen screen--center">
        <Progress view={view} matchup={matchup} />
        <AvatarImage avatarId={reader?.avatarId ?? ''} scale={3} />
        <h1 className="headline reader">{reader?.name ?? 'Someone'}, read it out loud!</h1>
        <WordPair words={matchup.words} />
        <p className="muted">
          {view.you === null
            ? 'Listen up! Voting opens on your phones once it’s been read.'
            : matchup.yourSide !== null
            ? 'One of the answers is yours, so you won’t vote on this one.'
            : 'You’ll vote as soon as it’s been read.'}
        </p>
        <Countdown label="Voting opens within" deadline={view.deadline} clockOffset={clockOffset} />
      </div>
    )
  }

  return (
    <div className="screen duel">
      <header className="row">
        <Progress view={view} matchup={matchup} />
        <div className="spacer" />
        <Countdown
          label={view.phase === 'voting' ? 'Vote' : 'Moving on in'}
          deadline={view.deadline}
          clockOffset={clockOffset}
        />
      </header>

      <WordPair words={matchup.words} />
      <p className="duel__hint">{hint(view, matchup)}</p>

      <div className="duel__answers">
        <Answer side={0} view={view} matchup={matchup} actions={actions} />
        <Answer side={1} view={view} matchup={matchup} actions={actions} />
      </div>

      {view.phase === 'voting' && view.waitingOn.length > 0 && (
        <div className="duel__waiting">
          <p className="muted duel__source">Still to vote</p>
          <div className="badges">
            {view.players
              .filter((player) => view.waitingOn.includes(player.id))
              .map((player) => (
                <PlayerBadge
                  key={player.id}
                  player={player}
                  stacked
                  {...(player.id === view.you ? { label: 'You' } : {})}
                />
              ))}
          </div>
        </div>
      )}

      {matchup.reveal?.source && (
        <div className="duel__origin">
          <PlayerBadge
            player={view.players.find((p) => p.id === matchup.reveal!.source!.playerId)}
            stacked
          />
          <p className="muted duel__source">
            wrote “{matchup.words[1]}” for: {matchup.reveal.source.prompt}
          </p>
        </div>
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

function ReadAloud({
  reader,
  matchup,
  deadline,
  clockOffset,
  onRead,
}: {
  reader: PublicPlayer | undefined
  matchup: MatchupView
  deadline: number | null
  clockOffset: number
  onRead(): void
}) {
  return (
    <div className="screen screen--center">
      <AvatarImage avatarId={reader?.avatarId ?? ''} scale={2} />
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
      <p className="muted">Tap once you’ve read it, and voting opens for everyone.</p>
      <Countdown label="Opens by itself in" deadline={deadline} clockOffset={clockOffset} />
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
  if (matchup.yourSide !== null) {
    return 'One of these is yours, so you don’t vote on this one.'
  }
  return matchup.yourVote === null 
    ? 'Tap the best answer to vote.'
    : 'Your vote is in!'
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
  const picked = matchup.yourVote === side
  const thumbed = matchup.yourThumbs.includes(side)
  const playerOf = (id: string) => view.players.find((p) => p.id === id)

  if (view.phase === 'voting') {
    // The whole card is the vote. Nothing inside it can be pressed for
    // anything else, so there is no wrong place to tap.
    if (actions && matchup.yourSide === null && matchup.yourVote === null) {
      return (
        <button
          type="button"
          className="answer answer--votable"
          onClick={() => actions.vote(matchup.id, side)}
        >
          <span className="answer__text">{text}</span>
          <span className="answer__cta">👍 Vote for this</span>
        </button>
      )
    }
    // Voted: only the pick is left, and nothing to press.
    if (matchup.yourVote !== null && !picked) return null
  }

  const classes = [
    'answer',
    reveal ? 'answer--revealed' : '',
    picked && !reveal ? 'answer--picked' : '',
    reveal?.won ? 'answer--won' : '',
    // Neither lost a tie, so neither is dimmed.
    matchup.reveal?.sides[side === 0 ? 1 : 0].won ? 'answer--lost' : '',
  ]

  return (
    <div className={classes.filter(Boolean).join(' ')}>
      <span className="answer__text">{text ?? <span className="muted">(no answer)</span>}</span>

      {reveal && (
        <div className="answer__result">
          <PlayerBadge player={playerOf(reveal.playerId)} scale={2} />
          <strong className="answer__points">+{reveal.points}</strong>
          {reveal.thumbs > 0 && <span>👍 {reveal.thumbs}</span>}
        </div>
      )}
      {reveal && reveal.voters.length > 0 && (
        <div className="answer__voters">
          <span className="muted">Voted for by</span>
          {reveal.voters.map((id) => (
            <PlayerBadge key={id} player={playerOf(id)} stacked />
          ))}
        </div>
      )}

      {yours && !reveal && <span className="muted">This one is yours</span>}
      {picked && !reveal && <span className="muted">Your vote</span>}

      {/* Only for an answer this player has not already backed with a vote. */}
      {actions && reveal && !yours && !picked && text !== null && (
        <button
          type="button"
          className={`thumb${thumbed ? ' thumb--on' : ''}`}
          aria-pressed={thumbed}
          onClick={() => actions.thumb(matchup.id, side, !thumbed)}
        >
          {thumbed ? '👍 Liked' : '👍 I liked this too'}
        </button>
      )}
    </div>
  )
}
