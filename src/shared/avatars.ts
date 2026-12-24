import bucket from '../assets/avatars/bucket.png'
import candy from '../assets/avatars/candy.png'
import cat from '../assets/avatars/cat.png'
import circle from '../assets/avatars/circle.png'
import cross from '../assets/avatars/cross.png'
import daisy from '../assets/avatars/daisy.png'
import diamond from '../assets/avatars/diamond.png'
import flower from '../assets/avatars/flower.png'
import heart from '../assets/avatars/heart.png'
import octagon from '../assets/avatars/octagon.png'
import plus from '../assets/avatars/plus.png'
import splat from '../assets/avatars/splat.png'
import square from '../assets/avatars/square.png'
import star from '../assets/avatars/star.png'
import thumb from '../assets/avatars/thumb.png'
import triangle from '../assets/avatars/triangle.png'
import type { Shade } from './doodle'

/**
 * Pixel art, 48×52. No two players share one, so there must never be fewer than
 * MAX_PLAYERS. Small enough that the build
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
  /**
   * Where the winner's crown sits, in the icon's own pixels: its left edge,
   * the row its bottom edge comes down to, and how many degrees it leans to
   * the right about the middle of that edge. See #/crowns for how they look.
   */
  crown: [left: number, base: number, tilt: number]
}

export const AVATARS: Avatar[] = [
  { id: 'circle', src: circle, colors: ['#55aaff', '#0055ff'], crown: [20, 7, 18] },
  { id: 'triangle', src: triangle, colors: ['#ff0055', '#990033'], crown: [12, 13, -14] },
  { id: 'square', src: square, colors: ['#00aa55', '#005a3c'], crown: [24, 7, 20] },
  { id: 'star', src: star, colors: ['#ffff55', '#ca9a1e'], crown: [14, 12, 14] },
  { id: 'bucket', src: bucket, colors: ['#ff5555', '#a83a2a'], crown: [7, 7, -16] },
  { id: 'heart', src: heart, colors: ['#ffaaff', '#cc44cc'], crown: [25, 10, 20] },
  { id: 'flower', src: flower, colors: ['#00ffaa', '#00bf80'], crown: [11, 9, -15] },
  { id: 'splat', src: splat, colors: ['#5555aa', '#2c2670'], crown: [13, 16, 12] },
  { id: 'octagon', src: octagon, colors: ['#ff5500', '#741700'], crown: [19, 7, 18] },
  { id: 'plus', src: plus, colors: ['#ff55aa', '#aa0077'], crown: [11, 8, -18] },
  { id: 'cat', src: cat, colors: ['#00aaaa', '#005566'], crown: [14, 19, 14] },
  { id: 'daisy', src: daisy, colors: ['#ffffff', '#555555'], crown: [15, 8, 16] },
  { id: 'thumb', src: thumb, colors: ['#55ffff', '#3096cb'], crown: [11, 7, -16] },
  { id: 'candy', src: candy, colors: ['#ff0000', '#500000'], crown: [16, 18, 16] },
  { id: 'diamond', src: diamond, colors: ['#ffaaaa', '#aa5555'], crown: [11, 9, -14] },
  { id: 'cross', src: cross, colors: ['#aaaa00', '#555500'], crown: [14, 18, 14] },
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
