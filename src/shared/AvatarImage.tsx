import type { CSSProperties } from 'react'

import { getAvatar } from './avatars'

/**
 * Drawn at whole multiples of its own pixels, since anything between smears
 * pixel art. Wide screens add one more: see .avatar.
 */
export type AvatarScale = 1 | 2 | 3

export function AvatarImage({ avatarId, scale = 1 }: { avatarId: string; scale?: AvatarScale }) {
  return (
    <img
      className="avatar"
      src={getAvatar(avatarId).src}
      style={{ '--scale': scale } as CSSProperties}
      alt=""
      draggable={false}
    />
  )
}
