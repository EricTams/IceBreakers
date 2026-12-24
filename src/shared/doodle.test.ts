import { describe, expect, it } from 'vitest'

import { AVATARS, inkColor, inkFor } from './avatars'
import { CANVAS_CELLS, CANVAS_SIZE, type Stroke, createDoodle, lineCells } from './doodle'
import { parseClientMessage } from './protocol'

describe('the canvas', () => {
  it('keeps the newest pixel whatever order they arrive in', () => {
    const strokes: Stroke[] = [
      { at: 10, ink: 1, cells: [0, 1, 2] },
      { at: 20, ink: 2, cells: [1, 2] },
      { at: 20, ink: 3, cells: [2] },
    ]
    const forwards = createDoodle()
    const backwards = createDoodle()
    strokes.forEach(forwards.paint)
    ;[...strokes].reverse().forEach(backwards.paint)
    expect([0, 1, 2].map(forwards.inkAt)).toEqual([1, 2, 3])
    expect(backwards.encode()).toBe(forwards.encode())
  })

  it('reports only the pixels that took', () => {
    const doodle = createDoodle()
    doodle.paint({ at: 20, ink: 1, cells: [5] })
    expect(doodle.paint({ at: 10, ink: 2, cells: [5, 6] })).toEqual([6])
  })

  it('survives being sent, and gives way to anything drawn after', () => {
    const doodle = createDoodle()
    doodle.paint({ at: 1e12, ink: 16, cells: [0, CANVAS_CELLS - 1] })
    const copy = createDoodle()
    copy.load(doodle.encode())
    expect(copy.encode()).toBe(doodle.encode())
    expect(copy.paint({ at: 1, ink: 2, cells: [0] })).toEqual([0])
    copy.load('')
    expect(copy.inkAt(0)).toBe(0)
  })
})

describe('lineCells', () => {
  it('joins two points without gaps', () => {
    expect(lineCells(0, 0, 3, 3)).toEqual([0, 1, 2, 3].map((i) => i * CANVAS_SIZE + i))
    expect(lineCells(4, 0, 4, 0)).toEqual([4])
  })

  it('leaves out what is off the canvas', () => {
    expect(lineCells(-2, 0, 1, 0)).toEqual([0, 1])
  })
})

describe('inks', () => {
  it('are two per icon and all different', () => {
    const colors = AVATARS.flatMap(({ id }) => [inkColor(inkFor(id, 0)), inkColor(inkFor(id, 1))])
    expect(colors).toEqual(AVATARS.flatMap((avatar) => avatar.colors))
    expect(new Set(colors).size).toBe(AVATARS.length * 2)
    expect(inkColor(0)).toBeNull()
  })
})

describe('a draw message', () => {
  const draw = (cells: unknown) => parseClientMessage({ t: 'draw', at: 1, shade: 0, cells })

  it('must stay on the canvas', () => {
    expect(draw([0, CANVAS_CELLS - 1])).not.toBeNull()
    for (const cells of [[CANVAS_CELLS], [-1], [0.5], ['0'], 'x', Array(600).fill(0)]) {
      expect(draw(cells)).toBeNull()
    }
  })
})
