import { useState } from 'react'
import { Link } from 'react-router-dom'

import { AvatarImage } from '../shared/AvatarImage'
import { AVATARS, inkFor, startingAvatar } from '../shared/avatars'
import { createDoodle } from '../shared/doodle'
import { DoodleCanvas } from './DoodleCanvas'

/**
 * The canvas by itself, at #/draw: no room and nobody else, for trying it out
 * without playing up to it. Any icon can be picked, to see its colours.
 */
export function DrawPage() {
  const [doodle] = useState(createDoodle)
  const [avatarId, setAvatarId] = useState(() => startingAvatar(''))

  return (
    <div className="screen waiting waiting--solo">
      <div className="waiting__say">
        <h1 className="headline">Draw mode</h1>
        <p className="tagline">
          <button type="button" className="linkbtn" onClick={() => doodle.load('')}>
            Clear
          </button>{' '}
          ·{' '}
          <Link className="linkbtn" to="/">
            Back to the start
          </Link>
        </p>
      </div>
      <DoodleCanvas
        doodle={doodle}
        avatarId={avatarId}
        onDraw={(cells, shade) =>
          doodle.paint({ at: Date.now(), ink: inkFor(avatarId, shade), cells })
        }
      />
      <div className="waiting__who drawicons">
        {AVATARS.map(({ id }) => (
          <button
            key={id}
            type="button"
            className={`avatarbtn${id === avatarId ? ' avatarbtn--on' : ''}`}
            aria-label={id}
            aria-pressed={id === avatarId}
            onClick={() => setAvatarId(id)}
          >
            <AvatarImage avatarId={id} />
          </button>
        ))}
      </div>
    </div>
  )
}
