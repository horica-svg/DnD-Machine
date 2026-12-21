import { describe, expect, it } from 'vitest'
import { MAP_H, MAP_W, connectStairs, deleteQuestion, dependentsOf, endsElsewhere, findSpot, fitRect, grow, mergePieces, mergeable, normalizeBuilding, normalizeItem, nudge, otherEnd, rectBetween, removePieces, roomsAtDoor, snapDoor, splitPiece, tryPlace, wallsOf } from './map'
import type { Floor, MapPiece, PieceKind } from './types'

describe('town map', () => {
  it('covers both cells whichever way the drag went', () => {
    expect(rectBetween({ x: 5, y: 6 }, { x: 2, y: 4 })).toEqual({ x: 2, y: 4, w: 4, h: 3 })
    expect(rectBetween({ x: 3, y: 3 }, { x: 3, y: 3 })).toEqual({ x: 3, y: 3, w: 1, h: 1 })
  })

  it('keeps rectangles whole and inside the grid', () => {
    expect(fitRect({ x: -4, y: 99, w: 3.4, h: 0 })).toEqual({ x: 0, y: MAP_H - 1, w: 3, h: 1 })
    expect(fitRect({ x: 39, y: 0, w: 5, h: 2 })).toEqual({ x: MAP_W - 5, y: 0, w: 5, h: 2 })
  })

  it('fills in missing fields of a stored building', () => {
    expect(normalizeItem({ name: 'Inn', x: 2 })).toMatchObject({ name: 'Inn', x: 2, y: 0, w: 1, h: 1, hidden: false })
  })
})

const piece = (id: string, kind: PieceKind, x: number, w = 1): MapPiece => ({ id, kind, name: '', x, y: 0, w, h: 1, hidden: false, sceneId: '' })

describe('building interiors', () => {
  it('gives old buildings a ground floor but leaves an emptied one alone', () => {
    expect(normalizeBuilding({ name: 'Inn' }).floors.map((f) => f.name)).toEqual(['Ground floor'])
    expect(normalizeBuilding({ floors: [] }).floors).toEqual([])
  })

  it('takes with a room only what is in no other room', () => {
    const pieces = [piece('a', 'room', 0, 4), piece('b', 'room', 3, 4), piece('table', 'feature', 1), piece('both', 'feature', 3), piece('far', 'feature', 9)]
    expect(dependentsOf(pieces, pieces[0]).map((p) => p.id)).toEqual(['table'])
    expect(dependentsOf(pieces, pieces[2])).toEqual([])
  })

  it('counts what will be deleted', () => {
    expect(deleteQuestion('Inn', [[3, 'floor'], [1, 'item inside']])).toBe(
      'Delete "Inn"? 4 other items depend on it and will be deleted too: 3 floors, 1 item inside.',
    )
    expect(deleteQuestion('Hall', [[3, 'item inside']])).toContain('3 items inside.')
    expect(deleteQuestion('Well', [[0, 'floor']])).toBe('Delete "Well"? Nothing else depends on it.')
  })
})

describe('placing things', () => {
  const box = (id: string, kind: PieceKind, x: number, y: number, w: number, h: number): MapPiece => ({ id, kind, name: '', x, y, w, h, hidden: false, sceneId: '' })
  const hall = box('hall', 'room', 2, 2, 6, 6)
  const table = box('table', 'feature', 3, 3, 2, 2)
  const floor = [hall, table]

  it('refuses overlaps but lets rooms share a wall', () => {
    expect(tryPlace(floor, box('new', 'room', 7, 2, 4, 4)).blocker).toEqual({ why: 'taken', by: hall })
    expect(tryPlace(floor, box('new', 'room', 8, 2, 4, 4)).blocker).toBeNull()
    expect(tryPlace(floor, box('new', 'stairs', 4, 4, 1, 1)).blocker).toEqual({ why: 'taken', by: table })
  })

  it('refuses things that stick out through a wall', () => {
    expect(tryPlace(floor, box('new', 'feature', 7, 5, 2, 1)).blocker).toMatchObject({ why: 'walls' })
    expect(tryPlace(floor, box('new', 'feature', 6, 5, 2, 1)).blocker).toBeNull()
    expect(tryPlace(floor, box('new', 'feature', 8, 5, 2, 1)).blocker).toBeNull()
    // Drawing a room through something that stands outside.
    expect(tryPlace([table], box('new', 'room', 4, 0, 5, 9)).blocker).toMatchObject({ why: 'walls' })
  })

  it('moves a room with everything in it, also when the edge of the map stops it', () => {
    const { moved, blocker } = tryPlace(floor, { ...hall, x: 99, y: 10 })
    expect(blocker).toBeNull()
    expect(moved.map((p) => [p.id, p.x, p.y])).toEqual([
      ['hall', MAP_W - 6, 10],
      ['table', MAP_W - 5, 11],
    ])
  })

  it('will not shrink a room past what is in it', () => {
    expect(tryPlace(floor, { ...hall, w: 2 }).blocker).toMatchObject({ why: 'walls', piece: table })
    expect(tryPlace(floor, { ...hall, w: 3 }).blocker).toBeNull()
  })

  it('steps over what is in the way, and stays put when there is no way past', () => {
    // Two wide, so it has to jump the wall rather than stop halfway through it.
    const cart = box('cart', 'feature', 6, 6, 2, 1)
    expect(nudge([...floor, cart], cart, { x: 1, y: 0 }).moved[0].x).toBe(8)
    const wall = box('wall', 'room', 8, 0, MAP_W - 8, MAP_H)
    expect(nudge([hall, wall], hall, { x: 1, y: 0 }).blocker).toEqual({ why: 'taken', by: wall })
  })

  it('finds a free place, in a room first', () => {
    expect(findSpot(floor, box('new', 'feature', 0, 0, 2, 2))).toMatchObject({ x: 5, y: 2 })
    expect(findSpot(floor, box('new', 'room', 0, 0, MAP_W, 25))).toBeNull()
  })
})

describe('doors', () => {
  const box = (id: string, kind: PieceKind, x: number, y: number, w: number, h: number): MapPiece => ({ id, kind, name: '', x, y, w, h, hidden: false, sceneId: '' })
  const hall = box('hall', 'room', 2, 2, 6, 6)
  const kitchen = box('kitchen', 'room', 8, 2, 4, 4)
  const shared = box('shared', 'door', 8, 3, 0, 1)
  const front = box('front', 'door', 4, 8, 1, 0)
  const floor = [hall, kitchen, shared, front]
  const ids = (list: MapPiece[]) => list.map((p) => p.id)

  it('links the two rooms that share its wall', () => {
    expect(ids(roomsAtDoor(floor, shared))).toEqual(['hall', 'kitchen'])
    expect(ids(roomsAtDoor(floor, front))).toEqual(['hall'])
  })

  it('snaps to the nearest wall and has to stay on one', () => {
    expect(snapDoor(floor, { x: 7.8, y: 4.5 })).toEqual({ x: 8, y: 4, w: 0, h: 1 })
    expect(snapDoor(floor, { x: 5.5, y: 2.2 }, 3)).toEqual({ x: 4, y: 2, w: 3, h: 0 })
    expect(snapDoor([], { x: 1, y: 1 })).toBeNull()
    expect(tryPlace(floor, box('new', 'door', 4, 4, 1, 0)).blocker).toEqual({ why: 'no wall' })
    expect(tryPlace(floor, box('new', 'door', 8, 3, 0, 2)).blocker).toEqual({ why: 'taken', by: shared })
  })

  it('goes with its room, while a shared door stays with the other room', () => {
    expect(ids(dependentsOf(floor, hall))).toEqual(['front'])
    const { moved, blocker } = tryPlace(floor, { ...hall, y: 12 })
    expect(blocker).toBeNull()
    expect(moved.map((p) => [p.id, p.x, p.y])).toEqual([['hall', 2, 12], ['front', 4, 18]])
  })

  it('follows a wall that moves when the room is resized, unless the wall gets too short', () => {
    expect(tryPlace(floor, grow(hall, 0, 3)).moved.find((p) => p.id === 'front')).toMatchObject({ y: 11, w: 1, h: 0 })
    expect(tryPlace([hall, front], grow(hall, -4, 0)).blocker).toMatchObject({ why: 'walls', piece: front })
  })

  it('only changes length', () => {
    expect(grow(front, 2, 5)).toMatchObject({ w: 3, h: 0 })
    expect(grow(shared, 5, -9)).toMatchObject({ w: 0, h: 1 })
  })

  it('is added to a shared wall first', () => {
    expect(ids(roomsAtDoor(floor, findSpot(floor, box('new', 'door', 0, 0, 1, 1))!))).toEqual(['hall', 'kitchen'])
    expect(findSpot([], box('new', 'door', 0, 0, 1, 1))).toBeNull()
  })

  it('turns old door blocks into lines, once', () => {
    const old = { floors: [{ pieces: [hall, box('a', 'door', 7, 4, 1, 1), box('b', 'door', 20, 20, 1, 1)] }] }
    const loaded = normalizeBuilding(old)
    expect(loaded.floors[0].pieces[1]).toMatchObject({ kind: 'door', x: 8, y: 4, w: 0, h: 1 })
    expect(loaded.floors[0].pieces[2]).toMatchObject({ kind: 'feature', name: 'Door' })
    expect(normalizeBuilding(loaded)).toEqual(loaded)
  })
})

describe('stairs', () => {
  const box = (id: string, kind: PieceKind, x: number, y: number, w: number, h: number): MapPiece => ({ id, kind, name: '', x, y, w, h, hidden: false, sceneId: '' })
  const steps = box('steps', 'stairs', 3, 3, 2, 3)
  const ground: Floor = { id: 'ground', name: 'Ground floor', pieces: [box('hall', 'room', 2, 2, 8, 8)] }
  const upper: Floor = { id: 'upper', name: 'Upper floor', pieces: [box('attic', 'room', 2, 2, 8, 8)] }

  it('puts a matching end straight above, and each end knows the other', () => {
    const floors = connectStairs([ground, upper], 'ground', steps, 'up')!
    const here = floors[0].pieces[1]
    const there = otherEnd(floors, here)!
    expect(there).toMatchObject({ floor: { id: 'upper' }, piece: { x: 3, y: 3, w: 2, h: 3 }, room: { id: 'attic' }, go: 'up' })
    expect(otherEnd(floors, there.piece)).toMatchObject({ piece: { id: 'steps' }, room: { id: 'hall' }, go: 'down' })
  })

  it('looks for the nearest free place in a room when straight above is not possible', () => {
    const small: Floor = { ...upper, pieces: [box('attic', 'room', 10, 2, 5, 5)] }
    const floors = connectStairs([ground, small], 'ground', steps, 'up')!
    expect(otherEnd(floors, floors[0].pieces[1])).toMatchObject({ piece: { x: 10, y: 3 }, room: { id: 'attic' } })
  })

  it('adds a missing floor, and moves the other end when the direction changes', () => {
    const up = connectStairs([ground], 'ground', steps, 'up')!
    expect(up.map((f) => f.name)).toEqual(['Ground floor', 'Upper floor'])
    expect(otherEnd(up, up[0].pieces[1])!.room).toBeUndefined()

    const down = connectStairs(up, 'ground', up[0].pieces[1], 'down')!
    expect(down.map((f) => [f.name, f.pieces.length])).toEqual([['Cellar', 1], ['Ground floor', 2], ['Upper floor', 0]])
  })

  it('removes the other end along with whatever takes the stairs away', () => {
    const floors = connectStairs([ground, upper], 'ground', steps, 'up')!
    expect(removePieces(floors, floors[0].pieces).map((f) => f.pieces.map((p) => p.id))).toEqual([[], ['attic']])
    expect(endsElsewhere(floors, floors[0].pieces)).toBe(1)
  })

  it('keeps the link when saved, and loads older stairs without one', () => {
    const floors = connectStairs([ground, upper], 'ground', steps, 'up')!
    const loaded = normalizeBuilding({ floors }).floors
    expect(otherEnd(loaded, loaded[0].pieces[1])!.floor.id).toBe('upper')
    expect(otherEnd([ground], steps)).toBeUndefined()
  })
})

describe('merged shapes', () => {
  const box = (id: string, kind: PieceKind, x: number, y: number, w: number, h: number): MapPiece => ({ id, kind, name: '', x, y, w, h, hidden: false, sceneId: '' })
  const get = (pieces: MapPiece[], id: string) => pieces.find((p) => p.id === id)!
  // A bar open to the right: the back, then the two arms.
  const parts = [box('back', 'feature', 4, 4, 1, 6), box('top', 'feature', 5, 4, 4, 1), box('bottom', 'feature', 5, 9, 4, 1)]
  const withTop = mergePieces(parts, parts[0], parts[1])!.pieces
  const bar = get(mergePieces(withTop, get(withTop, 'back'), parts[2])!.pieces, 'back')

  it('joins touching pieces into one, and leaves the gap in a C free', () => {
    expect(bar).toMatchObject({ x: 4, y: 4, w: 5, h: 6 })
    expect(bar.parts).toHaveLength(3)
    expect(tryPlace([bar], box('stool', 'feature', 6, 6, 1, 1)).blocker).toBeNull()
    expect(tryPlace([bar], box('stool', 'feature', 6, 4, 1, 1)).blocker).toEqual({ why: 'taken', by: bar })
  })

  it('only offers pieces of the same kind that share an edge', () => {
    const others = [...parts, box('corner', 'feature', 3, 3, 1, 1), box('steps', 'stairs', 3, 5, 1, 1)]
    expect(mergeable(others, parts[0]).map((m) => [m.piece.id, m.side])).toEqual([['top', 'right'], ['bottom', 'right']])
    const rooms = [box('a', 'room', 0, 0, 4, 4), box('b', 'room', 4, 0, 4, 4), box('in a', 'feature', 3, 1, 1, 1), box('in b', 'feature', 4, 1, 1, 1)]
    expect(mergeable(rooms, rooms[2])).toEqual([])
  })

  it('becomes a plain rectangle again when the pieces form one', () => {
    const two = [box('a', 'feature', 0, 0, 2, 2), box('b', 'feature', 2, 0, 3, 2)]
    const [whole] = mergePieces(two, two[0], two[1])!.pieces
    expect(whole).toMatchObject({ x: 0, w: 5, h: 2 })
    expect(whole.parts).toBeUndefined()
  })

  // An L: a hall with a narrower wing on its right.
  const hall = box('hall', 'room', 2, 2, 6, 8)
  const wing = box('wing', 'room', 8, 2, 5, 3)
  const between = box('between', 'door', 8, 3, 0, 1)
  const front = box('front', 'door', 10, 5, 1, 0)
  const merged = mergePieces([hall, wing, between, front], hall, wing)!
  const lounge = get(merged.pieces, 'hall')

  it('opens the wall between two rooms, with its doors, and keeps the walls around them', () => {
    expect(merged.lostDoors).toBe(1)
    expect(merged.pieces.map((p) => p.id)).toEqual(['hall', 'front'])
    expect(roomsAtDoor(merged.pieces, front)).toEqual([lounge])
    expect(tryPlace(merged.pieces, box('new', 'door', 8, 3, 0, 1)).blocker).toEqual({ why: 'no wall' })
    expect(snapDoor([lounge], { x: 8.2, y: 7.5 })).toEqual({ x: 8, y: 7, w: 0, h: 1 })
    expect(wallsOf(lounge)).toHaveLength(6)
  })

  it('holds what crosses the old wall, but not what is in the missing corner', () => {
    const table = box('table', 'feature', 7, 3, 3, 1)
    expect(tryPlace(merged.pieces, table).blocker).toBeNull()
    expect(tryPlace(merged.pieces, box('new', 'feature', 7, 6, 3, 1)).blocker).toMatchObject({ why: 'walls' })
    const { moved, blocker } = tryPlace([...merged.pieces, table], { ...lounge, x: 20 })
    expect(blocker).toBeNull()
    expect(moved.map((p) => [p.id, p.x])).toEqual([['hall', 20], ['front', 28], ['table', 25]])
    expect(splitPiece([...merged.pieces, table], lounge)).toBeNull()
  })

  it('can be split back, and is not resized as a whole', () => {
    const split = splitPiece([{ ...bar, x: 14 }], { ...bar, x: 14 })!
    expect(split.map((p) => [p.x, p.y, p.w, p.h])).toEqual([[14, 4, 1, 6], [15, 4, 4, 1], [15, 9, 4, 1]])
    expect(split[0].id).toBe('back')
    expect(new Set(split.map((p) => p.id)).size).toBe(3)
    expect(grow(bar, 3, 3)).toEqual(bar)
  })

  it('survives saving, and drops a damaged shape', () => {
    const load = (piece: unknown) => normalizeBuilding({ floors: [{ pieces: [piece] }] }).floors[0].pieces[0]
    expect(load(JSON.parse(JSON.stringify(bar)))).toEqual(bar)
    expect(load({ ...bar, parts: [null, { x: 'a' }] }).parts).toBeUndefined()
  })
})
