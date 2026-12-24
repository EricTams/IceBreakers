import { type PointerEvent, useEffect, useRef, useState } from 'react'

import { getAvatar, inkColor } from '../shared/avatars'
import { CANVAS_CELLS, CANVAS_SIZE, type Doodle, type Shade, lineCells } from '../shared/doodle'

interface Point {
  x: number
  y: number
}

interface Props {
  doodle: Doodle
  /** Both absent on the shared screen, which only shows the drawing. */
  avatarId?: string | undefined
  onDraw?: ((cells: number[], shade: Shade) => void) | undefined
}

/** The shared canvas, and for a player the two colours they can draw on it in. */
export function DoodleCanvas({ doodle, avatarId, onDraw }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [shade, setShade] = useState<Shade>(0)
  /** Where each finger last was, so lines join up. */
  const fingers = useRef(new Map<number, Point>())

  // Painted straight to the canvas: strokes arrive far too often for React.
  useEffect(() => {
    const context = ref.current!.getContext('2d')!
    const show = (cell: number): void => {
      const x = cell % CANVAS_SIZE
      const y = Math.floor(cell / CANVAS_SIZE)
      const color = inkColor(doodle.inkAt(cell))
      context.clearRect(x, y, 1, 1)
      if (!color) return
      context.fillStyle = color
      context.fillRect(x, y, 1, 1)
    }
    const showAll = (): void => {
      for (let cell = 0; cell < CANVAS_CELLS; cell++) show(cell)
    }
    showAll()
    return doodle.subscribe((cells) => (cells ? cells.forEach(show) : showAll()))
  }, [doodle])

  function pointOf(event: { clientX: number; clientY: number }): Point {
    const box = ref.current!.getBoundingClientRect()
    return {
      x: Math.floor(((event.clientX - box.left) / box.width) * CANVAS_SIZE),
      y: Math.floor(((event.clientY - box.top) / box.height) * CANVAS_SIZE),
    }
  }

  function stroke(pointerId: number, to: Point): void {
    const from = fingers.current.get(pointerId) ?? to
    fingers.current.set(pointerId, to)
    const cells = lineCells(from.x, from.y, to.x, to.y)
    if (cells.length > 0) onDraw?.(cells, shade)
  }

  function press(event: PointerEvent<HTMLCanvasElement>): void {
    if (event.button !== 0) return
    // Keeps the line going when a finger strays off the edge and back.
    event.currentTarget.setPointerCapture(event.pointerId)
    fingers.current.delete(event.pointerId)
    stroke(event.pointerId, pointOf(event))
  }

  function move(event: PointerEvent<HTMLCanvasElement>): void {
    const from = fingers.current.get(event.pointerId)
    if (!from) return
    // Phones report several moves at once; using them all keeps curves round.
    const moves = event.nativeEvent.getCoalescedEvents?.() ?? []
    for (const each of moves.length > 0 ? moves : [event]) {
      const to = pointOf(each)
      const last = fingers.current.get(event.pointerId)!
      if (to.x !== last.x || to.y !== last.y) stroke(event.pointerId, to)
    }
  }

  const lift = (event: PointerEvent): void => void fingers.current.delete(event.pointerId)

  return (
    <>
      <div className="doodle">
        <canvas
          ref={ref}
          className={`doodle__ink${onDraw ? ' doodle--live' : ''}`}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          role="img"
          aria-label="The drawing everyone is making"
          {...(onDraw
            ? {
                onPointerDown: press,
                onPointerMove: move,
                onPointerUp: lift,
                onPointerCancel: lift,
              }
            : {})}
        />
      </div>
      {onDraw && (
        <div className="inks" role="group" aria-label="Your colors">
          {getAvatar(avatarId ?? '').colors.map((color, index) => (
            <button
              key={color}
              type="button"
              className={`ink${index === shade ? ' ink--on' : ''}`}
              style={{ background: color }}
              aria-label={index === 0 ? 'Normal color' : 'Darker color'}
              aria-pressed={index === shade}
              onClick={() => setShade(index as Shade)}
            />
          ))}
        </div>
      )}
    </>
  )
}
