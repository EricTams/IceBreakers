import bucket from '../assets/avatars/bucket.png'
import circle from '../assets/avatars/circle.png'
import flower from '../assets/avatars/flower.png'
import heart from '../assets/avatars/heart.png'
import splat from '../assets/avatars/splat.png'
import square from '../assets/avatars/square.png'
import star from '../assets/avatars/star.png'
import triangle from '../assets/avatars/triangle.png'

/**
 * Pixel art, 48×52, one for each seat in a full room. Small enough that the
 * build inlines them, so a face never pops in late.
 */
export interface Avatar {
  id: string
  src: string
}

export const AVATARS: Avatar[] = [
  { id: 'circle', src: circle },
  { id: 'triangle', src: triangle },
  { id: 'square', src: square },
  { id: 'star', src: star },
  { id: 'bucket', src: bucket },
  { id: 'heart', src: heart },
  { id: 'flower', src: flower },
  { id: 'splat', src: splat },
]

export function getAvatar(id: string): Avatar {
  return AVATARS.find((avatar) => avatar.id === id) ?? AVATARS[0]!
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
