import { useEffect, useRef, useState } from 'react'

import { autoSubmitDelay } from '../client/autoSubmit'
import { Countdown } from '../shared/Countdown'
import type { Doodle, Shade } from '../shared/doodle'
import { MAX_ANSWER_LENGTH, MAX_MADLIB_LENGTH } from '../shared/gameState'
import type { RoomView, Task } from '../shared/view'
import { WaitingScreen } from './WaitingScreen'

interface Props {
  view: RoomView
  tasks: Task[]
  clockOffset: number
  doodle: Doodle
  onAnswer(taskId: string, text: string): void
  onDraw(cells: number[], shade: Shade): void
}

/** One thing to write at a time, for madlibs and links both. */
export function WritingScreen({ view, tasks, clockOffset, doodle, onAnswer, onDraw }: Props) {
  // A phone that reloads mid-phase picks up at the first one it had not sent.
  const [index, setIndex] = useState(() => {
    const next = tasks.findIndex((task) => task.answer === null)
    return next === -1 ? tasks.length : next
  })
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const draftOf = (task: Task): string => drafts[task.id] ?? task.answer ?? ''

  /** Whatever is typed but not sent when the clock runs out still counts. */
  const sendUnsent = useRef<() => void>(() => {})
  sendUnsent.current = () => {
    for (const task of tasks) {
      const draft = draftOf(task).trim()
      if (draft && draft !== task.answer) onAnswer(task.id, draft)
    }
  }

  useEffect(() => {
    if (view.deadline === null) return
    const delay = autoSubmitDelay(view.deadline, clockOffset, Date.now())
    const timer = setTimeout(() => sendUnsent.current(), delay)
    return () => clearTimeout(timer)
  }, [view.deadline, clockOffset])

  const task = tasks[index]
  if (!task) {
    // Everything has been passed, but something may have been skipped or lost
    // on the way: only the host's copy says it is really done.
    const missing = tasks.findIndex((entry) => entry.answer === null)
    return (
      <>
        <WaitingScreen view={view} clockOffset={clockOffset} doodle={doodle} onDraw={onDraw} />
        {missing !== -1 && (
          <button type="button" className="btn writing__missing" onClick={() => setIndex(missing)}>
            You left one blank
          </button>
        )}
      </>
    )
  }

  const draft = draftOf(task)
  const last = index === tasks.length - 1

  return (
    <form
      className="screen writing"
      onSubmit={(event) => {
        event.preventDefault()
        const text = draft.trim()
        if (!text) return
        onAnswer(task.id, text)
        setIndex(index + 1)
      }}
    >
      <header className="row">
        <p className="eyebrow">
          {task.kind === 'madlib' ? 'Fill in the blanks' : `Round ${view.roundIndex + 1}`} ·{' '}
          {index + 1} of {tasks.length}
        </p>
        <div className="spacer" />
        <Countdown deadline={view.deadline} clockOffset={clockOffset} />
      </header>

      {task.kind === 'madlib' ? (
        <>
          <h2 className="writing__prompt">{task.prompt}</h2>
          <p className="muted writing__note">
            Someone else will have to connect your answer to a random word.
          </p>
        </>
      ) : (
        <>
          <p className="muted writing__ask">Write what connects…</p>
          <WordPair words={task.words} />
        </>
      )}

      {/* The same element from one task to the next, so the phone's keyboard
          stays up rather than bouncing between questions. */}
      <input
        className="input"
        value={draft}
        onChange={(event) => setDrafts({ ...drafts, [task.id]: event.target.value })}
        maxLength={task.kind === 'madlib' ? MAX_MADLIB_LENGTH : MAX_ANSWER_LENGTH}
        placeholder="A word or short phrase"
        aria-label="Your answer"
        autoComplete="off"
        autoFocus
        enterKeyHint={last ? 'done' : 'next'}
      />

      <div className="row">
        {index > 0 && (
          <button type="button" className="btn btn--ghost" onClick={() => setIndex(index - 1)}>
            Back
          </button>
        )}
        <button className="btn btn--wide" type="submit" disabled={!draft.trim()}>
          {last ? 'Done' : 'Next'}
        </button>
      </div>
      <p className="muted writing__note">If time runs out, whatever you’ve typed is sent.</p>
    </form>
  )
}

export function WordPair({ words }: { words: [string, string] }) {
  return (
    <div className="pair">
      <span className="pair__word">{words[0]}</span>
      <span className="pair__and">and</span>
      <span className="pair__word pair__word--theirs">{words[1]}</span>
    </div>
  )
}
