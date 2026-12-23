import { getAvatar } from '../shared/avatars'
import type { PublicPlayer } from '../shared/gameState'

export function PlayerBadge({ player }: { player: PublicPlayer | undefined }) {
  const avatar = getAvatar(player?.avatarId ?? '')
  return (
    <span className="badge">
      <span className="badge__avatar" style={{ background: avatar.color }}>
        {avatar.glyph}
      </span>
      {player?.name ?? 'Someone'}
    </span>
  )
}
