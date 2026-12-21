import { newId } from './combat'
import type { Building, Floor, Id, MapItem, MapPiece, PieceKind, Rect } from './types'

/** The town grid, in cells. */
export const MAP_W = 40
export const MAP_H = 30

export interface Cell {
  x: number
  y: number
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n) || 0))

/** Snaps a rectangle to whole cells and keeps it inside the grid. A door stays a line. */
export function fitRect<T extends Rect & { kind?: string }>(rect: T): T {
  const door = rect.kind === 'door'
  const w = door && rect.w === 0 ? 0 : clamp(rect.w, 1, MAP_W)
  const h = door && rect.w !== 0 ? 0 : clamp(rect.h, 1, MAP_H)
  return { ...rect, w, h, x: clamp(rect.x, 0, MAP_W - w), y: clamp(rect.y, 0, MAP_H - h) }
}

/** The rectangle covering both cells, whichever way the pointer was dragged. */
export const rectBetween = (a: Cell, b: Cell) => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(a.x - b.x) + 1,
  h: Math.abs(a.y - b.y) + 1,
})

/** Fills in anything a stored or imported item lacks. */
export function normalizeItem(input: unknown): MapItem {
  const i = (input ?? {}) as Partial<MapItem>
  return fitRect({
    id: i.id || newId(),
    name: i.name ?? '',
    x: i.x ?? 0,
    y: i.y ?? 0,
    w: i.w ?? 1,
    h: i.h ?? 1,
    hidden: i.hidden === true,
    sceneId: i.sceneId ?? '',
  })
}

export const PIECE_KINDS: PieceKind[] = ['room', 'door', 'stairs', 'feature']

export const newFloor = (name: string): Floor => ({ id: newId(), name, pieces: [] })

const normalizePiece = (input: unknown): MapPiece => {
  const { kind, w, h, twin, parts } = (input ?? {}) as Partial<MapPiece>
  const item: MapPiece = { ...normalizeItem(input), kind: kind && PIECE_KINDS.includes(kind) ? kind : 'feature' }
  if (kind === 'stairs' && twin) item.twin = twin
  if ((kind === 'room' || kind === 'feature') && Array.isArray(parts) && parts.length > 1 && parts.every((p) => p && [p.x, p.y, p.w, p.h].every(Number.isFinite))) {
    return { ...item, ...shapeOf(parts.map((p) => fitRect({ x: item.x + p.x, y: item.y + p.y, w: p.w, h: p.h }))) }
  }
  return kind === 'door' && (w === 0 || h === 0) ? fitRect({ ...item, w: w ?? 1, h: h ?? 1 }) : item
}

/** Buildings saved before interiors existed get an empty ground floor. */
export function normalizeBuilding(input: unknown): Building {
  const floors = (input as Partial<Building> | null)?.floors
  return {
    ...normalizeItem(input),
    floors: Array.isArray(floors)
      ? floors.map((f) => {
          const pieces = Array.isArray(f?.pieces) ? f.pieces.map(normalizePiece) : []
          return { id: f?.id || newId(), name: f?.name ?? '', pieces: pieces.map((p) => upgradeDoor(p, pieces)) }
        })
      : [newFloor('Ground floor')],
  }
}

/** A building on the town map (no kind) or something on a floor. */
export type Placed = MapItem & { kind?: string; parts?: Rect[] }

/** The rectangles an item covers: itself, or the parts of a merged shape. */
export const partsOf = (item: Placed): Rect[] => item.parts?.map((p) => ({ ...p, x: item.x + p.x, y: item.y + p.y })) ?? [item]

/** The place and shape of rectangles taken together. No parts when they simply form a bigger rectangle. */
function shapeOf(rects: Rect[]): Rect & Pick<MapPiece, 'parts'> {
  const x = Math.min(...rects.map((r) => r.x))
  const y = Math.min(...rects.map((r) => r.y))
  const w = Math.max(...rects.map((r) => r.x + r.w)) - x
  const h = Math.max(...rects.map((r) => r.y + r.h)) - y
  const full = rects.reduce((sum, r) => sum + r.w * r.h, 0) === w * h
  return { x, y, w, h, parts: full ? undefined : rects.map((r) => ({ x: r.x - x, y: r.y - y, w: r.w, h: r.h })) }
}

const commonArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

const overlaps = (a: Placed, b: Placed) => partsOf(a).some((p) => partsOf(b).some((q) => commonArea(p, q) > 0))

/** Parts never overlap each other, so their shares of a rectangle add up. */
const contains = (outer: Placed, inner: Placed) =>
  partsOf(inner).every((p) => partsOf(outer).reduce((sum, q) => sum + commonArea(p, q), 0) === p.w * p.h)

const roomsIn = <T extends Placed>(items: T[]) => items.filter((p) => p.kind === 'room')

/** One cell of a grid line is wall when the item is on one side of it only. */
function isWall(item: Placed, horizontal: boolean, line: number, at: number) {
  const covers = (x: number, y: number) => partsOf(item).some((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h)
  return horizontal ? covers(at, line - 1) !== covers(at, line) : covers(line - 1, at) !== covers(line, at)
}

/** The straight walls around an item, as lines without width or height. */
export function wallsOf(item: Placed): Rect[] {
  const walls: Rect[] = []
  for (const horizontal of [true, false]) {
    const [start, end] = horizontal ? [item.x, item.x + item.w] : [item.y, item.y + item.h]
    for (const line of new Set(partsOf(item).flatMap((p) => (horizontal ? [p.y, p.y + p.h] : [p.x, p.x + p.w])))) {
      let from = start
      for (let at = start; at <= end; at++) {
        if (at < end && isWall(item, horizontal, line, at)) continue
        if (at > from) walls.push(horizontal ? { x: from, y: line, w: at - from, h: 0 } : { x: line, y: from, w: 0, h: at - from })
        from = at + 1
      }
    }
  }
  return walls
}

/** A door is a line: no height on a horizontal wall, no width on a vertical one. */
const onWall = (room: Placed, door: Rect) =>
  Array.from({ length: Math.max(door.w, door.h) }).every((_, i) => (door.h === 0 ? isWall(room, true, door.y, door.x + i) : isWall(room, false, door.x, door.y + i)))

/** The rooms a door opens into: two when it is on a wall they share. */
export const roomsAtDoor = <T extends Placed>(items: T[], door: T): T[] => roomsIn(items).filter((room) => onWall(room, door))

const belongs = (room: Placed, item: Placed) => (item.kind === 'door' ? onWall(room, item) : overlaps(item, room))

/** What belongs to a room, and moves or goes with it: what is in it, or on its walls, and in no other room. */
export function dependentsOf<T extends Placed>(items: T[], target: T): T[] {
  if (target.kind !== 'room') return []
  const others = roomsIn(items).filter((p) => p.id !== target.id)
  return items.filter((p) => p.kind !== 'room' && belongs(target, p) && !others.some((room) => belongs(room, p)))
}

/** The door-sized piece of wall closest to a point, or null when there are no rooms. */
export function snapDoor(items: Placed[], at: Cell, length = 1): Rect | null {
  let best: Rect | null = null
  let nearest = Infinity
  for (const room of roomsIn(items)) {
    for (const wall of wallsOf(room)) {
      const horizontal = wall.h === 0
      const line = horizontal ? wall.y : wall.x
      const [along, across] = horizontal ? [at.x, at.y] : [at.y, at.x]
      const [start, size] = horizontal ? [wall.x, wall.w] : [wall.y, wall.h]
      const distance = Math.hypot(across - line, Math.max(start - along, 0, along - start - size))
      if (distance >= nearest) continue
      nearest = distance
      const first = clamp(Math.floor(along - (length - 1) / 2), start, start + Math.max(0, size - length))
      best = horizontal ? { x: first, y: line, w: length, h: 0 } : { x: line, y: first, w: 0, h: length }
    }
  }
  return best
}

/** Lengthens a door along its wall until it reaches the point. */
export function stretchDoor(door: Rect, to: Cell): Rect {
  if (door.h === 0) return { ...door, x: Math.min(door.x, Math.floor(to.x)), w: Math.abs(Math.floor(to.x) - door.x) + 1 }
  return { ...door, y: Math.min(door.y, Math.floor(to.y)), h: Math.abs(Math.floor(to.y) - door.y) + 1 }
}

/** Makes an item bigger or smaller from its bottom right corner. A door only changes length. */
export function grow<T extends Placed>(item: T, dx: number, dy: number): T {
  if (item.kind === 'door') return item.h === 0 ? { ...item, w: Math.max(1, item.w + dx) } : { ...item, h: Math.max(1, item.h + dy) }
  // shortcut: a merged shape has to be split to resize it, until its parts can be dragged one by one.
  if (item.parts) return item
  return { ...item, w: Math.min(item.w + dx, MAP_W - item.x), h: Math.min(item.h + dy, MAP_H - item.y) }
}

/** Doors used to be blocks inside a room. They move to its nearest wall; one outside any room is kept as a feature. */
function upgradeDoor(piece: MapPiece, pieces: MapPiece[]): MapPiece {
  if (piece.kind !== 'door' || piece.w === 0 || piece.h === 0) return piece
  const rooms = pieces.filter((r) => r.kind === 'room' && overlaps(r, piece))
  const middle = { x: piece.x + piece.w / 2, y: piece.y + piece.h / 2 }
  const wall = snapDoor(rooms, middle)
  if (!wall) return { ...piece, kind: 'feature', name: piece.name || 'Door' }
  return { ...piece, ...snapDoor(rooms, middle, wall.h === 0 ? piece.w : piece.h) }
}

/** Why something cannot go where it was put. */
export type Blocker<T> = { why: 'taken'; by: T } | { why: 'walls'; room: T; piece: T } | { why: 'no wall' }

function conflict<T extends Placed>(moved: T, fixed: T): Blocker<T> | null {
  if (moved.kind === 'door' || fixed.kind === 'door') {
    if (moved.kind !== fixed.kind) return null
    const sameLine = moved.h === 0 ? fixed.h === 0 && moved.y === fixed.y : fixed.w === 0 && moved.x === fixed.x
    const meet = moved.h === 0 ? moved.x < fixed.x + fixed.w && fixed.x < moved.x + moved.w : moved.y < fixed.y + fixed.h && fixed.y < moved.y + moved.h
    return sameLine && meet ? { why: 'taken', by: fixed } : null
  }
  if (!overlaps(moved, fixed)) return null
  if ((moved.kind === 'room') === (fixed.kind === 'room')) return { why: 'taken', by: fixed }
  const [room, piece] = moved.kind === 'room' ? [moved, fixed] : [fixed, moved]
  return contains(room, piece) ? null : { why: 'walls', room, piece }
}

export interface Placement<T> {
  /** The placed item first, then whatever moved along with it. */
  moved: T[]
  blocker: Blocker<T> | null
}

/**
 * Puts an item (new, or an existing one with a new place or size) on the map. Items never overlap, things on
 * a floor are either fully inside a room or fully outside, and doors sit on walls. A moved room takes its
 * contents and doors along; doors on a wall that moves when a room is resized follow that wall.
 */
export function tryPlace<T extends Placed>(items: T[], target: T): Placement<T> {
  const next = fitRect(target)
  const before = items.find((x) => x.id === next.id)
  const inside = before ? dependentsOf(items, before) : []
  const moved = [next]
  if (next.kind === 'door') {
    if (roomsAtDoor(items, next).length === 0) return { moved, blocker: { why: 'no wall' } }
  } else if (before && before.w === next.w && before.h === next.h) {
    moved.push(...inside.map((p) => ({ ...p, x: p.x + next.x - before.x, y: p.y + next.y - before.y })))
  } else if (before) {
    for (const p of inside) {
      if (p.kind !== 'door') {
        if (!contains(next, p)) return { moved, blocker: { why: 'walls', room: next, piece: p } }
        continue
      }
      const door = { ...p }
      if (p.h === 0 && p.y === before.y + before.h) door.y = next.y + next.h
      if (p.w === 0 && p.x === before.x + before.w) door.x = next.x + next.w
      if (!onWall(next, door)) return { moved, blocker: { why: 'walls', room: next, piece: p } }
      moved.push(door)
    }
  }
  const ids = new Set(moved.map((x) => x.id))
  for (const fixed of items) {
    if (ids.has(fixed.id)) continue
    for (const item of moved) {
      const blocker = conflict(item, fixed)
      if (blocker) return { moved, blocker }
    }
  }
  return { moved, blocker: null }
}

/** Moves an item one step, or past whatever is in the way to the next free place in that direction. */
export function nudge<T extends Placed>(items: T[], item: T, step: Cell): Placement<T> {
  const first = tryPlace(items, { ...item, x: item.x + step.x, y: item.y + step.y })
  let result = first
  for (let n = 2; result.blocker; n++) {
    const target = { ...item, x: item.x + step.x * n, y: item.y + step.y * n }
    if (target.x < 0 || target.y < 0 || target.x + target.w > MAP_W || target.y + target.h > MAP_H) return first
    result = tryPlace(items, target)
  }
  return result
}

/**
 * The free place for a new item that is closest to a point, or null when there is none.
 * Prefers a wall two rooms share for a door, and inside a room for other things.
 */
export function findSpot<T extends Placed>(items: T[], item: T, near: Cell = { x: 0, y: 0 }): T | null {
  const free = (spot: T) => !tryPlace(items, spot).blocker
  if (item.kind === 'door') {
    const spots = roomsIn(items)
      .flatMap(wallsOf)
      .flatMap((wall) =>
        Array.from({ length: Math.max(wall.w, wall.h) }, (_, i) =>
          wall.h === 0 ? { ...item, x: wall.x + i, y: wall.y, w: 1, h: 0 } : { ...item, x: wall.x, y: wall.y + i, w: 0, h: 1 },
        ),
      )
      .filter(free)
    return spots.find((s) => roomsAtDoor(items, s).length > 1) ?? spots[0] ?? null
  }
  const inRooms = item.kind !== undefined && item.kind !== 'room'
  let best: T | null = null
  let least = Infinity
  for (let y = 0; y + item.h <= MAP_H; y++) {
    for (let x = 0; x + item.w <= MAP_W; x++) {
      const spot = { ...item, x, y }
      const outside = inRooms && !roomsIn(items).some((r) => contains(r, spot))
      // Any place in a room beats every place outside.
      const cost = Math.hypot(x - near.x, y - near.y) + (outside ? MAP_W + MAP_H : 0)
      if (cost >= least || !free(spot)) continue
      best = spot
      least = cost
    }
  }
  return best
}

export type Side = 'left' | 'right' | 'above' | 'below'

/** Where another item touches this one along an edge, or null when it does not. */
function touchingSide(item: Placed, other: Placed): Side | null {
  for (const a of partsOf(item)) {
    for (const b of partsOf(other)) {
      if (a.y < b.y + b.h && b.y < a.y + a.h) {
        if (a.x + a.w === b.x) return 'right'
        if (b.x + b.w === a.x) return 'left'
      }
      if (a.x < b.x + b.w && b.x < a.x + a.w) {
        if (a.y + a.h === b.y) return 'below'
        if (b.y + b.h === a.y) return 'above'
      }
    }
  }
  return null
}

/**
 * Makes one piece out of two that touch. It keeps the first one's name and scene, or else takes the second's.
 * Doors on the wall that disappears between two rooms go. Null when a room wall runs between the two.
 */
export function mergePieces(pieces: MapPiece[], piece: MapPiece, other: MapPiece): { pieces: MapPiece[]; lostDoors: number } | null {
  const merged: MapPiece = {
    ...piece,
    name: piece.name || other.name,
    sceneId: piece.sceneId || other.sceneId,
    hidden: piece.hidden || other.hidden,
    ...shapeOf([...partsOf(piece), ...partsOf(other)]),
  }
  const joined = pieces.filter((p) => p.id !== other.id).map((p) => (p.id === piece.id ? merged : p))
  if (joined.some((p) => p.id !== merged.id && conflict(merged, p))) return null
  const kept = joined.filter((p) => p.kind !== 'door' || roomsAtDoor(joined, p).length > 0)
  return { pieces: kept, lostDoors: joined.length - kept.length }
}

/** The pieces a room or feature can be merged with. */
export function mergeable(pieces: MapPiece[], piece: MapPiece): { piece: MapPiece; side: Side }[] {
  if (piece.kind !== 'room' && piece.kind !== 'feature') return []
  return pieces.flatMap((other) => {
    const side = other.kind === piece.kind && other.id !== piece.id ? touchingSide(piece, other) : null
    return side && mergePieces(pieces, piece, other) ? [{ piece: other, side }] : []
  })
}

/** Takes a merged shape apart; the first part keeps its name and scene. Null when something stands where a wall would return. */
export function splitPiece(pieces: MapPiece[], piece: MapPiece): MapPiece[] | null {
  const split = partsOf(piece).map(({ x, y, w, h }, i): MapPiece => {
    const part = { ...piece, x, y, w, h, parts: undefined }
    return i === 0 ? part : { ...part, id: newId(), name: '', sceneId: '' }
  })
  const rest = pieces.filter((p) => p.id !== piece.id)
  return rest.some((p) => split.some((s) => conflict(s, p))) ? null : [...rest, ...split]
}

export type Direction = 'up' | 'down'

/** Where stairs lead: the matching stairs, their floor, and the room they stand in. */
export function otherEnd(floors: Floor[], stairs: MapPiece) {
  if (!stairs.twin) return undefined
  const to = floors.findIndex((f) => f.pieces.some((p) => p.id === stairs.twin))
  if (to < 0) return undefined
  const floor = floors[to]
  const piece = floor.pieces.find((p) => p.id === stairs.twin)!
  const from = floors.findIndex((f) => f.pieces.some((p) => p.id === stairs.id))
  const go: Direction = to > from ? 'up' : 'down'
  return { floor, piece, room: roomsIn(floor.pieces).find((r) => contains(r, piece)), go }
}

/** How many pieces on other floors go when these do: the far ends of the stairs among them. */
export const endsElsewhere = (floors: Floor[], gone: MapPiece[]) =>
  floors.flatMap((f) => f.pieces).filter((p) => p.twin && gone.some((g) => g.id === p.twin) && !gone.some((g) => g.id === p.id)).length

/** Takes pieces away, with the far end of any stairs among them. */
export const removePieces = (floors: Floor[], gone: MapPiece[]): Floor[] => {
  const ids = new Set<Id | undefined>(gone.map((p) => p.id))
  return floors.map((f) => ({ ...f, pieces: f.pieces.filter((p) => !ids.has(p.id) && !(p.twin && ids.has(p.twin))) }))
}

/**
 * Puts stairs on a floor (or updates them) and gives them a matching end on the floor above or below, which
 * is added if the building has none. Null when there is no free place for the other end.
 */
export function connectStairs(floors: Floor[], floorId: Id, stairs: MapPiece, go: Direction): Floor[] | null {
  let list = floors.map((f) => ({ ...f, pieces: f.pieces.filter((p) => p.id !== stairs.twin && p.id !== stairs.id) }))
  const at = list.findIndex((f) => f.id === floorId)
  let target = list[go === 'up' ? at + 1 : at - 1]
  if (!target) {
    target = newFloor(go === 'up' ? 'Upper floor' : 'Cellar')
    list = go === 'up' ? [...list, target] : [target, ...list]
  }
  const end = findSpot(target.pieces, { ...stairs, id: newId(), twin: stairs.id }, stairs)
  if (!end) return null
  return list.map((f) => {
    if (f.id === floorId) return { ...f, pieces: [...f.pieces, { ...stairs, twin: end.id }] }
    return f.id === target.id ? { ...f, pieces: [...f.pieces, end] } : f
  })
}

/** Pluralises the first word, so "item inside" becomes "items inside". */
const plural = (n: number, words: string) => `${n} ${n === 1 ? words : words.replace(/^\w+/, '$&s')}`

/** The confirmation text shown before anything is removed from the map. */
export function deleteQuestion(name: string, parts: [count: number, word: string][]): string {
  const total = parts.reduce((sum, [n]) => sum + n, 0)
  if (total === 0) return `Delete "${name}"? Nothing else depends on it.`
  const list = parts.filter(([n]) => n > 0).map(([n, word]) => plural(n, word))
  return `Delete "${name}"? ${total} other ${total === 1 ? 'item depends' : 'items depend'} on it and will be deleted too: ${list.join(', ')}.`
}
