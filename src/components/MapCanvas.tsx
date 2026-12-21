import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { MAP_H, MAP_W, grow, nudge, partsOf, rectBetween, snapDoor, stretchDoor, tryPlace, wallsOf, type Blocker, type Cell, type Placed, type Placement } from '../domain/map'
import type { Id, MapItem, Scene } from '../domain/types'

/** `from` and `to` are exact points; cellOf gives the square they are in. */
type Drag = { kind: 'draw' | 'move' | 'resize'; id: Id; from: Cell; to: Cell }

const STEP: Record<string, Cell> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

const pointAt = (e: PointerEvent<SVGSVGElement>) =>
  new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())

const cellOf = (p: Cell): Cell => ({
  x: Math.min(MAP_W - 1, Math.max(0, Math.floor(p.x))),
  y: Math.min(MAP_H - 1, Math.max(0, Math.floor(p.y))),
})

/** How an item is drawn: doors get some thickness across their wall. */
function outline(item: MapItem & { kind?: string }, thickness = 0.5) {
  if (item.kind !== 'door') return { x: item.x, y: item.y, width: item.w, height: item.h }
  const across = thickness / 2
  return item.h === 0
    ? { x: item.x, y: item.y - across, width: item.w, height: thickness }
    : { x: item.x - across, y: item.y, width: thickness, height: item.h }
}

/** A merged shape: one fill, and a border only around the outside. */
function MergedShape({ item }: { item: Placed }) {
  const fill = partsOf(item).map((p) => `M${p.x} ${p.y}h${p.w}v${p.h}h${-p.w}z`).join('')
  const border = wallsOf(item).map((l) => `M${l.x} ${l.y}l${l.w} ${l.h}`).join('')
  return (
    <>
      <path className="shape" d={fill} style={{ stroke: 'none' }} />
      {/* Square ends close the corners, but would also close the gaps of a dashed border. */}
      <path className="shape" d={border} style={{ fill: 'none', strokeLinecap: item.hidden ? 'butt' : 'square' }} />
    </>
  )
}

/** Where the name and scene mark go: the biggest part, since the middle of a C is not on it. */
const mainPart = (item: Placed) => partsOf(item).reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a))

/** The pointer has not left the square it started in. */
const clicked = ({ from, to }: Drag) => {
  const a = cellOf(from)
  const b = cellOf(to)
  return a.x === b.x && a.y === b.y
}

interface Props<T extends MapItem> {
  label: string
  /** Sets the look: open ground outside, or a floor plan. */
  look: 'town' | 'interior'
  /** Used for items without a name. */
  noun: (item: T) => string
  /** What is written on an item. */
  caption: (item: T) => string
  /** Later items are drawn on top. */
  items: T[]
  editing: boolean
  /** When a drag draws a new item: on empty ground, anywhere (also a single click), or never. */
  draw: 'empty' | 'anywhere' | 'never'
  /** The item that drawing creates, before it has a place. */
  blank: T
  selectedId: Id
  /** An item to point out, '' for none. */
  hintId?: Id
  onSelect: (id: Id) => void
  onAdd: (item: T) => void
  /** Items with a new place or size: the one that was dragged and whatever moved with it. */
  onPlace: (moved: T[]) => void
  onDelete: (item: T) => void
  /** Play mode: the item was clicked. */
  onOpen?: (item: T) => void
  /** The scene that happens at an item, shown as a marker. */
  sceneOf: (item: T) => Scene | undefined
}

export function MapCanvas<T extends Placed>(props: Props<T>) {
  const { items, editing, draw, selectedId, onSelect, onDelete } = props
  const [drag, setDrag] = useState<Drag | null>(null)
  const [notice, setNotice] = useState('')
  /** Where the pointer is while placing a door, to show which wall it will go on. */
  const [hover, setHover] = useState<Cell | null>(null)
  const selected = items.find((x) => x.id === selectedId)
  const placingDoor = editing && draw === 'anywhere' && props.blank.kind === 'door'

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  // On the window, so it also works right after drawing, when nothing on the map has focus.
  useEffect(() => {
    if (!editing || !selected) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.key !== 'Backspace' && e.key !== 'Delete') || e.repeat) return
      if (e.target instanceof Element && e.target.matches('input:not([type=checkbox]), textarea, select')) return
      e.preventDefault()
      onDelete(selected)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, selected, onDelete])

  const called = (item: T) => (item.name ? `“${item.name}”` : `the ${props.noun(item).toLowerCase()}`)
  const explain = (b: Blocker<T> | null) => {
    if (!b) return ''
    if (b.why === 'no wall') return 'A door has to sit on the wall of a room.'
    if (b.why === 'walls' && b.piece.kind === 'door') return `The wall of ${called(b.room)} would be too short for ${called(b.piece)}.`
    return b.why === 'taken' ? `That spot is taken by ${called(b.by)}.` : `The walls of ${called(b.room)} would cut through ${called(b.piece)}.`
  }

  /** What the current drag would do if it ended now. */
  const attempt = ((): Placement<T> | null => {
    if (!drag) return null
    const from = cellOf(drag.from)
    const to = cellOf(drag.to)
    if (drag.kind === 'draw') {
      if (props.blank.kind !== 'door') return tryPlace(items, { ...props.blank, ...rectBetween(from, to) })
      const wall = snapDoor(items, drag.from)
      return wall ? tryPlace(items, { ...props.blank, ...stretchDoor(wall, clicked(drag) ? drag.from : drag.to) }) : { moved: [], blocker: { why: 'no wall' } }
    }
    const item = items.find((x) => x.id === drag.id)
    if (!item || clicked(drag)) return null
    if (drag.kind === 'resize') return tryPlace(items, grow(item, to.x - from.x, to.y - from.y))
    // A door jumps to whichever wall is nearest the pointer.
    if (item.kind === 'door') return tryPlace(items, { ...item, ...snapDoor(items, drag.to, Math.max(item.w, item.h)) })
    return tryPlace(items, { ...item, x: item.x + to.x - from.x, y: item.y + to.y - from.y })
  })()
  const blocked = explain(attempt?.blocker ?? null)

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    const target = e.target as SVGElement
    const hit = target.closest<SVGElement>('[data-id]')?.dataset.id ?? ''
    if (!editing) {
      if (!hit) onSelect('')
      return
    }
    setNotice('')
    const id = draw === 'anywhere' ? '' : hit
    const kind = !id ? 'draw' : target.dataset.handle ? 'resize' : 'move'
    onSelect(id)
    const p = pointAt(e)
    const outside = p.x < 0 || p.y < 0 || p.x >= MAP_W || p.y >= MAP_H
    if (kind === 'draw' && (draw === 'never' || outside)) return
    setHover(null)
    setDrag({ kind, id, from: p, to: p })
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const up = () => {
    if (!drag) return
    setDrag(null)
    // In 'empty' mode a plain click only deselects.
    if (!attempt || (drag.kind === 'draw' && clicked(drag) && draw !== 'anywhere')) return
    if (attempt.blocker) return setNotice(blocked)
    if (drag.kind === 'draw') props.onAdd(attempt.moved[0])
    else props.onPlace(attempt.moved)
  }

  const onKey = (e: KeyboardEvent, item: T) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (!editing) return props.onOpen?.(item)
      return onSelect(item.id)
    }
    const step = STEP[e.key]
    if (!editing || !step) return
    e.preventDefault()
    onSelect(item.id)
    const result = e.shiftKey ? tryPlace(items, grow(item, step.x, step.y)) : nudge(items, item, step)
    setNotice(explain(result.blocker))
    if (!result.blocker) props.onPlace(result.moved)
  }

  const moved = new Map((drag?.kind !== 'draw' && attempt ? attempt.moved : []).map((x) => [x.id, x]))
  const shown = items.map((x) => moved.get(x.id) ?? x)
  const wall = hover && placingDoor ? snapDoor(items, hover) : null
  const preview = drag?.kind === 'draw' ? attempt?.moved[0] : wall && { ...props.blank, ...wall }
  const message = editing ? blocked || notice : ''

  return (
    <div className={`map-stage ${props.look}`}>
      <svg
        className={`map ${editing ? 'editing' : ''} ${editing && draw === 'anywhere' ? 'drawing' : ''}`}
        // One spare cell all round keeps walls on the edge from being clipped.
        viewBox={`-1 -1 ${MAP_W + 2} ${MAP_H + 2}`}
        aria-label={props.label}
        onPointerDown={down}
        onPointerMove={(e) => (drag ? setDrag({ ...drag, to: pointAt(e) }) : placingDoor && setHover(pointAt(e)))}
        onPointerLeave={() => setHover(null)}
        onPointerUp={up}
        onPointerCancel={() => setDrag(null)}
      >
        <defs>
          <pattern id="map-major" width="5" height="5" patternUnits="userSpaceOnUse">
            <path d="M5 0H0V5" />
          </pattern>
          <pattern id="map-fine" width="1" height="1" patternUnits="userSpaceOnUse">
            <path d="M1 0H0V1" />
          </pattern>
          <pattern id="map-steps" width="1" height="0.5" patternUnits="userSpaceOnUse">
            <rect className="step-floor" width="1" height="0.5" />
            <path className="step" d="M0 0H1" />
          </pattern>
        </defs>
        <rect className="map-ground" width={MAP_W} height={MAP_H} />
        {editing && <rect width={MAP_W} height={MAP_H} fill="url(#map-major)" />}
        {shown.map((item, i) => {
          const name = item.name || props.noun(item)
          const box = outline(item)
          const handle = Math.min(item.w, item.h) > 1 ? 1 : 0.4
          const scene = props.sceneOf(items[i])
          const label = [name, item.hidden && 'hidden from players', scene && `scene: ${scene.title || 'untitled'}${scene.done ? ', done' : ''}`].filter(Boolean).join(', ')
          return (
            <g
              key={item.id}
              data-id={item.id}
              className={`map-item ${item.kind ?? 'house'} ${item.hidden ? 'hidden-item' : ''} ${item.id === selectedId ? 'selected' : ''} ${item.id === props.hintId ? 'hint' : ''} ${blocked && moved.has(item.id) ? 'blocked' : ''}`}
              role="button"
              tabIndex={0}
              aria-label={label}
              onClick={() => !editing && props.onOpen?.(items[i])}
              onKeyDown={(e) => onKey(e, items[i])}
            >
              {/* Easier to hit than the thin line itself. */}
              {item.kind === 'door' && <rect className="hit" {...outline(item, 1)} />}
              {item.parts ? <MergedShape item={item} /> : <rect className="shape" {...box} />}
              {editing && draw !== 'anywhere' && item.id === selectedId && !item.parts && (
                // Small on thin items, so there is still room to grab and move them.
                <rect data-handle className="handle" x={box.x + box.width - handle} y={box.y + box.height - handle} width={handle} height={handle} />
              )}
            </g>
          )
        })}
        {/* The fine grid only appears while something is being placed. */}
        {drag && <rect className="map-overlay" width={MAP_W} height={MAP_H} fill="url(#map-fine)" />}
        {preview && <rect className={`map-preview ${blocked ? 'blocked' : ''}`} {...outline(preview)} />}
        {/* Names and scene marks go last so nothing covers them. A room's name sits at its top, clear of the furniture. */}
        <g className="map-names" aria-hidden="true">
          {shown.map((item) => {
            const at = mainPart(item)
            return (
              <text key={item.id} className={item.kind ?? 'house'} x={at.x + at.w / 2} y={item.kind === 'room' && at.h > 2 ? at.y + 0.95 : at.y + at.h / 2}>
                {props.caption(item)}
              </text>
            )
          })}
          {shown.map((item) => {
            const scene = props.sceneOf(item)
            const at = mainPart(item)
            const [x, y] = [at.x + at.w - 0.95, at.y + 0.95]
            return (
              scene && (
                <g key={item.id} className={`scene-mark ${scene.done ? 'done' : ''}`}>
                  <circle cx={x} cy={y} r="0.55" />
                  <text className="mark" x={x} y={y}>
                    {scene.done ? '✓' : '!'}
                  </text>
                </g>
              )
            )
          })}
        </g>
      </svg>
      <p className={`map-notice ${message ? 'show' : ''}`} role="status">
        {message}
      </p>
    </div>
  )
}
