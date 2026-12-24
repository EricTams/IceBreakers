import type { CSSProperties } from 'react'

import { getAvatar } from './avatars'

/**
 * Drawn at whole multiples of its own pixels, since anything between smears
 * pixel art. Wide screens add one more: see .avatar.
 */
export type AvatarScale = 1 | 2 | 3

/** How tall the crown itself is. The blank around it in the art is cropped off. */
const CROWN_HEIGHT = 20

interface Props {
  avatarId: string
  scale?: AvatarScale
  /** For whoever won. Takes some room above the icon for the crown to rise into. */
  crowned?: boolean
}

export function AvatarImage({ avatarId, scale = 1, crowned = false }: Props) {
  const { src, crown } = getAvatar(avatarId)
  const style = { '--scale': scale } as CSSProperties
  if (!crowned) return <img className="avatar" src={src} style={style} alt="" draggable={false} />

  const place = {
    '--x': crown[0],
    '--y': crown[1] - CROWN_HEIGHT,
    '--tilt': `${crown[2]}deg`,
  } as CSSProperties
  return (
    <span className="crowned" style={style}>
      <img className="avatar" src={src} style={style} alt="" draggable={false} />
      <span className="crowned__crown" style={place} role="img" aria-label="Winner" />
    </span>
  )
}
