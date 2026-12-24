import bucket from '../assets/avatars/bucket.png'
import circle from '../assets/avatars/circle.png'
import flower from '../assets/avatars/flower.png'
import heart from '../assets/avatars/heart.png'
import splat from '../assets/avatars/splat.png'
import square from '../assets/avatars/square.png'
import star from '../assets/avatars/star.png'
import triangle from '../assets/avatars/triangle.png'
import type { Shade } from './doodle'

/**
 * Pixel art, 48×52, one for each seat in a full room: no two players share one,
 * so there must never be fewer than MAX_PLAYERS. Small enough that the build
 * inlines them, so a face never pops in late.
 */
export interface Avatar {
  id: string
  src: string
  /**
   * What its player draws with: the icon's main colour, then a darker one of
   * much the same hue, kept clear of everyone else's.
   */
  colors: [string, string]
}

export const AVATARS: Avatar[] = [
  { id: 'circle', src: circle, colors: ['#55aaff', '#0055ff'] },
  { id: 'triangle', src: triangle, colors: ['#ff0055', '#990033'] },
  { id: 'square', src: square, colors: ['#00aa55', '#006d3c'] },
  { id: 'star', src: star, colors: ['#ffff55', '#c9a01e'] },
  { id: 'bucket', src: bucket, colors: ['#ff5555', '#a83a2a'] },
  { id: 'heart', src: heart, colors: ['#ffaaff', '#cc44cc'] },
  { id: 'flower', src: flower, colors: ['#00ffaa', '#00a59b'] },
  { id: 'splat', src: splat, colors: ['#5555aa', '#3f35a0'] },
]

export function getAvatar(id: string): Avatar {
  return AVATARS.find((avatar) => avatar.id === id) ?? AVATARS[0]!
}

export function isAvatar(id: string): boolean {
  return AVATARS.some((avatar) => avatar.id === id)
}

/** A player's colour as the canvas stores it. Never 0, which is a bare pixel. */
export function inkFor(avatarId: string, shade: Shade): number {
  return AVATARS.indexOf(getAvatar(avatarId)) * 2 + shade + 1
}

/** Null for a bare pixel. */
export function inkColor(ink: number): string | null {
  return AVATARS[(ink - 1) >> 1]?.colors[(ink - 1) & 1] ?? null
}

/** Any icon nobody has, or null when the room is full. */
export function freeAvatar(taken: ReadonlySet<string>): string | null {
  const free = AVATARS.filter((avatar) => !taken.has(avatar.id))
  return free[Math.floor(Math.random() * free.length)]?.id ?? null
}

/**
 * The avatar a phone starts on: the one it used last, or any at all. A fixed
 * default would fill the room with whichever came first. Phones that played
 * before these were drawn remember an emoji, which counts as none.
 */
export function startingAvatar(rememberedId: string): string {
  const remembered = AVATARS.find((avatar) => avatar.id === rememberedId)
  return (remembered ?? AVATARS[Math.floor(Math.random() * AVATARS.length)]!).id
}
