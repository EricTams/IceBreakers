import loopUrl from '../assets/sounds/low-time-loop.mp3'
import pointsUrl from '../assets/sounds/points.mp3'
import screenUrl from '../assets/sounds/screen-change.mp3'
import unanimousUrl from '../assets/sounds/unanimous.mp3'
import winUrl from '../assets/sounds/win.mp3'
import type { Cue } from './cues'

/**
 * Plays the sounds. Web Audio rather than <audio> tags, because a phone lets a
 * page make noise only once it has been touched, and this way one touch
 * anywhere does for every sound there is.
 */

const URLS: Record<Cue | 'loop', string> = {
  screen: screenUrl,
  points: pointsUrl,
  unanimous: unanimousUrl,
  win: winUrl,
  loop: loopUrl,
}

const MUTED_KEY = 'icebreakers.muted'

// Otherwise an iPhone or iPad on silent plays nothing. Safari only.
const { audioSession } = navigator as Navigator & { audioSession?: { type: string } }
if (audioSession) audioSession.type = 'playback'

const context = 'AudioContext' in window ? new AudioContext() : null
const volume = context?.createGain()
const buffers: Partial<Record<Cue | 'loop', AudioBuffer>> = {}

let loopWanted = false
let loop: AudioBufferSourceNode | null = null

let muted = readMuted()
const listeners = new Set<() => void>()

if (context && volume) {
  volume.gain.value = muted ? 0 : 1
  volume.connect(context.destination)
  for (const name of Object.keys(URLS) as Array<Cue | 'loop'>) void load(context, name)
}

/** Call once. Every touch counts, since a phone call can take the sound away again. */
export function unlockSoundOnTouch(): void {
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, unlock, { capture: true, passive: true })
  }
}

function unlock(): void {
  if (context && context.state !== 'running') void context.resume().catch(() => {})
}

async function load(into: AudioContext, name: Cue | 'loop'): Promise<void> {
  try {
    const response = await fetch(URLS[name])
    if (!response.ok) return
    buffers[name] = await into.decodeAudioData(await response.arrayBuffer())
    if (name === 'loop') syncLoop()
  } catch {
    // The game plays the same without it.
  }
}

/** How long a sound may wait for the phone to let it play. */
const RESUME_MS = 300

export async function playCue(cue: Cue): Promise<void> {
  if (!context) return
  if (context.state !== 'running') {
    // Dropped if it takes any longer: a sound for a moment that has gone is
    // worse than none, and they would all play together at the next touch.
    const resumed = context.resume().then(() => true, () => false)
    const late = new Promise<boolean>((done) => setTimeout(() => done(false), RESUME_MS))
    if (!(await Promise.race([resumed, late]))) return
  }
  start(cue)
}

export function setLooping(on: boolean): void {
  loopWanted = on
  syncLoop()
}

function syncLoop(): void {
  if (loopWanted && !loop) {
    loop = start('loop')
  } else if (!loopWanted && loop) {
    loop.stop()
    loop = null
  }
}

function start(name: Cue | 'loop'): AudioBufferSourceNode | null {
  const buffer = buffers[name]
  if (!context || !volume || !buffer) return null
  const source = context.createBufferSource()
  source.buffer = buffer
  source.loop = name === 'loop'
  source.connect(volume)
  source.start()
  return source
}

// --- mute -------------------------------------------------------------------

export function isMuted(): boolean {
  return muted
}

/** Turns the volume down rather than stopping anything, so unmuting picks it back up. */
export function setMuted(next: boolean): void {
  muted = next
  if (volume) volume.gain.value = next ? 0 : 1
  try {
    localStorage.setItem(MUTED_KEY, next ? '1' : '0')
  } catch {
    // Private browsing: it still holds until the page goes.
  }
  listeners.forEach((listener) => listener())
}

export function subscribeMuted(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1'
  } catch {
    return false
  }
}
