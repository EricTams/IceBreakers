import { AvatarImage, type AvatarScale } from './AvatarImage'
import type { PublicPlayer } from './gameState'

/** A player's face and name: how a player is shown everywhere. */
export function PlayerBadge({
  player,
  scale = 1,
  stacked = false,
  label,
}: {
  player: PublicPlayer | undefined
  scale?: AvatarScale
  /** Name under the face rather than beside it. */
  stacked?: boolean
  /** Shown in place of the name. */
  label?: string
}) {
  return (
    <span className={`badge${stacked ? ' badge--stacked' : ''}`}>
      <AvatarImage avatarId={player?.avatarId ?? ''} scale={scale} />
      <span className="badge__name">{label ?? player?.name ?? 'Someone'}</span>
    </span>
  )
}
