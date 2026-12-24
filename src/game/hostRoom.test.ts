import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ClientHandlers } from '../net/transport'
import { AVATARS, inkFor } from '../shared/avatars'
import { createDoodle } from '../shared/doodle'
import type { HostMessage } from '../shared/protocol'
import { PROTOCOL_VERSION } from '../shared/protocol'
import { BUILD_SHA } from '../version'

/** Captures what the host hands the transport, so a phone can be faked. */
const peer = vi.hoisted(() => ({ handlers: null as any, sent: [] as unknown[] }))

vi.mock('../net/peerHost', () => ({
  createPeerHost: (handlers: unknown) => {
    peer.handlers = handlers
    queueMicrotask(() => peer.handlers.onReady('ACDF'))
    return {
      send: (_c: string, m: unknown) => peer.sent.push(m),
      broadcast: (m: unknown) => peer.sent.push(m),
      disconnect: () => {},
      destroy: () => {},
    }
  },
  watchIce: () => {},
}))

import { createHostRoom } from './hostRoom'

function installStorage() {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  })
}

/** Icons are one each, so every fake player needs their own. */
const icons = new Map<string, string>()
function iconOf(id: string): string {
  if (!icons.has(id)) icons.set(id, AVATARS[icons.size]!.id)
  return icons.get(id)!
}

/** A phone: says hello over the faked transport, then plays. */
function phone(conn: string, id: string, build = BUILD_SHA) {
  return {
    helloWithBuild: () =>
      peer.handlers.onMessage(conn, {
        t: 'hello',
        protocol: PROTOCOL_VERSION,
        build,
        playerId: id,
        secret: `s-${id}`,
        name: id,
        avatarId: iconOf(id),
        clientTime: Date.now(),
      }),
    hello: () =>
      peer.handlers.onMessage(conn, {
        t: 'hello',
        protocol: PROTOCOL_VERSION,
        build: BUILD_SHA,
        playerId: id,
        secret: `s-${id}`,
        name: id,
        avatarId: iconOf(id),
        clientTime: Date.now(),
      }),
    start: () => peer.handlers.onMessage(conn, { t: 'start' }),
  }
}

/** The host playing on its own device, through the in-process loopback. */
function localPlayer(room: ReturnType<typeof createHostRoom>, id: string) {
  const seen: HostMessage[] = []
  const handlers: ClientHandlers = {
    onOpen: () => {},
    onMessage: (m) => seen.push(m),
    onReconnecting: () => {},
    onFailure: () => {},
  }
  const transport = room.attachLocalClient(handlers)
  return {
    seen,
    hello: () =>
      transport.send({
        t: 'hello',
        protocol: PROTOCOL_VERSION,
        build: BUILD_SHA,
        playerId: id,
        secret: `s-${id}`,
        name: id,
        avatarId: iconOf(id),
        clientTime: Date.now(),
      }),
    start: () => transport.send({ t: 'start' }),
  }
}

beforeEach(() => {
  peer.handlers = null
  peer.sent = []
  icons.clear()
  installStorage()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const quiet = { onStateChange: () => {}, onReady: () => {}, onFailure: () => {} }

describe('host playing on its own device', () => {
  it('leads the room even when a phone got in first', () => {
    const room = createHostRoom(quiet)
    const host = localPlayer(room, 'host')
    phone('c1', 'guest').hello()
    phone('c2', 'other').hello()
    host.hello()
    expect(room.getState().leaderId).toBe('host')

    host.start()
    expect(room.getState().phase).toBe('madlibs')
    const last = host.seen.filter((message) => message.t === 'state').at(-1)!
    expect(last.view.tasks).toHaveLength(5)
    room.destroy()
  })
})

describe('a shared screen', () => {
  it('can start the game without a seat', () => {
    const room = createHostRoom(quiet)
    for (const id of ['a', 'b', 'c']) phone(id, id).hello()
    room.start()
    expect(room.getState().phase).toBe('madlibs')
    room.destroy()
  })
})

describe('a message from a connection holding no seat', () => {
  it('is answered rather than dropped, so the client can do something about it', () => {
    const room = createHostRoom(quiet)
    phone('c1', 'stranger').start()
    expect(peer.sent).toContainEqual(expect.objectContaining({ t: 'error', code: 'not-seated' }))
    room.destroy()
  })
})

describe('changing name and icon after being seated', () => {
  it('takes the new ones without giving up the seat or the score', () => {
    const room = createHostRoom({
      onStateChange: () => {},
      onReady: () => {},
      onFailure: () => {},
    })

    const guest = phone('c1', 'guest')
    guest.hello()
    const before = room.getState().players[0]!

    peer.handlers.onMessage('c1', {
      t: 'hello',
      protocol: PROTOCOL_VERSION,
      build: BUILD_SHA,
      playerId: 'guest',
      secret: 's-guest',
      name: 'Renamed',
      avatarId: 'splat',
      clientTime: Date.now(),
    })

    const after = room.getState().players[0]!
    expect(room.getState().players).toHaveLength(1)
    expect(after.id).toBe(before.id)
    expect(after.name).toBe('Renamed')
    expect(after.avatarId).toBe('splat')
    expect(after.score).toBe(before.score)

    room.destroy()
  })
})

describe('a phone on the wrong build', () => {
  it('is turned away rather than seated', () => {
    const room = createHostRoom({
      onStateChange: () => {},
      onReady: () => {},
      onFailure: () => {},
    })

    phone('c1', 'stale', 'deadbee').helloWithBuild()

    expect(room.getState().players).toHaveLength(0)
    expect(peer.sent).toContainEqual(
      expect.objectContaining({ t: 'error', code: 'protocol-mismatch' }),
    )

    room.destroy()
  })

  it('is turned away even when its protocol number happens to match', () => {
    // The case the protocol number alone cannot catch: a cached bundle that
    // nobody thought to bump, behaving differently while claiming to agree.
    const room = createHostRoom({
      onStateChange: () => {},
      onReady: () => {},
      onFailure: () => {},
    })

    phone('c1', 'stale', `${BUILD_SHA}-old`).helloWithBuild()
    expect(room.getState().players).toHaveLength(0)

    room.destroy()
  })

  it('seats a phone on the matching build', () => {
    const room = createHostRoom({
      onStateChange: () => {},
      onReady: () => {},
      onFailure: () => {},
    })

    phone('c1', 'current').hello()
    expect(room.getState().players).toHaveLength(1)

    room.destroy()
  })
})

describe('the shared canvas', () => {
  const draw = (conn: string, cells: number[], at = Date.now()) =>
    peer.handlers.onMessage(conn, { t: 'draw', at, shade: 1, cells })

  /** Three players in, with the first done writing. */
  function waiting() {
    const room = createHostRoom(quiet)
    for (const id of ['a', 'b', 'c']) phone(id, id).hello()
    room.start()
    for (const { id, playerId } of room.getState().madlibs) {
      if (playerId === 'a') peer.handlers.onMessage('a', { t: 'answer', taskId: id, text: 'x' })
    }
    return room
  }

  it('takes strokes only from players who have finished, in their own colour', () => {
    vi.useFakeTimers()
    const room = waiting()
    draw('b', [1])
    draw('a', [2])
    expect(room.doodle.inkAt(1)).toBe(0)
    const ink = inkFor(iconOf('a'), 1)
    expect(room.doodle.inkAt(2)).toBe(ink)

    vi.advanceTimersByTime(200)
    expect(peer.sent).toContainEqual({
      t: 'paint',
      strokes: [{ at: expect.any(Number), ink, cells: [2] }],
    })
    room.destroy()
    vi.useRealTimers()
  })

  it('does not let a phone with a fast clock paint what nobody can paint over', () => {
    vi.useFakeTimers()
    const room = waiting()
    draw('a', [3], Date.now() + 1e9)
    vi.advanceTimersByTime(2000)
    const { paint } = room.doodle
    expect(paint({ at: Date.now(), ink: 5, cells: [3] })).toEqual([3])
    room.destroy()
    vi.useRealTimers()
  })

  it('is sent whole to a phone that comes back', () => {
    const room = waiting()
    draw('a', [7])
    peer.sent = []
    phone('a2', 'a').hello()
    const sent = peer.sent.find((m: any) => m.t === 'canvas') as any
    const copy = createDoodle()
    copy.load(sent.pixels)
    expect(copy.inkAt(7)).toBe(room.doodle.inkAt(7))
    expect(copy.inkAt(7)).not.toBe(0)
    room.destroy()
  })
})

describe('a phone that has not joined yet', () => {
  it('is told which icons are gone', () => {
    const room = createHostRoom(quiet)
    phone('a', 'a').hello()
    peer.sent = []
    peer.handlers.onConnect('new')
    expect(peer.sent).toEqual([{ t: 'icons', taken: { [iconOf('a')]: 'a' } }])
    room.destroy()
  })
})
