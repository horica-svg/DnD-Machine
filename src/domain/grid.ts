/** Battle grid: 5-foot squares, movement against speed, and opportunity attacks. */
import { parseStats } from './attacks'
import { isDefeated } from './combat'
import type { Combatant, Terrain } from './types'

export const GRID_W = 24
export const GRID_H = 14
export const SQUARE_FT = 5
export const DEFAULT_SPEED = 30

export interface Pos {
  x: number
  y: number
}

/** 5e grid rule: every square costs 5 ft, diagonals included. */
export const distanceFt = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * SQUARE_FT

/** Walking speed: set on the combatant, else "Speed 40 ft." in its stats, else 30 ft. */
export const speedOf = (c: Combatant) => c.speed ?? parseStats(c.stats).speed ?? DEFAULT_SPEED

/** Feet this creature may still move this turn (Dash doubles its speed). */
export const movementLeft = (c: Combatant) => speedOf(c) * (c.dashed ? 2 : 1) - (c.moved ?? 0)

/** Players and their allies on one side, monsters and NPCs on the other. */
const hostile = (a: Combatant, b: Combatant) => (a.kind === 'pc') !== (b.kind === 'pc')

/**
 * Creatures that may make an opportunity attack when `mover` goes from `from` to `to`:
 * hostile, still standing, within 5 ft at the start and out of reach at the end.
 * shortcut: assumes 5 ft reach and a straight move; reach weapons and paths that leave and re-enter reach are not tracked.
 */
export function opportunityAttackers(mover: Combatant, from: Pos, to: Pos, all: Combatant[]): Combatant[] {
  if (mover.disengaged) return []
  return all.filter(
    (c) =>
      c.id !== mover.id &&
      c.pos &&
      hostile(c, mover) &&
      !isDefeated(c) &&
      c.hp > 0 &&
      distanceFt(c.pos, from) <= SQUARE_FT &&
      distanceFt(c.pos, to) > SQUARE_FT,
  )
}

/** Puts everyone without a square on the grid: players on the left, the rest on the right. */
export function placeAll(all: Combatant[]): Combatant[] {
  const taken = new Set(all.filter((c) => c.pos).map((c) => `${c.pos!.x},${c.pos!.y}`))
  const free = (cols: number[]) => {
    for (const x of cols)
      for (let y = 0; y < GRID_H; y++) {
        if (!taken.has(`${x},${y}`)) {
          taken.add(`${x},${y}`)
          return { x, y }
        }
      }
    return { x: 0, y: 0 }
  }
  return all.map((c) =>
    c.pos ? c : { ...c, pos: c.kind === 'pc' ? free([2, 3, 1, 4]) : free([GRID_W - 3, GRID_W - 4, GRID_W - 2, GRID_W - 5]) },
  )
}

const key = (p: Pos) => `${p.x},${p.y}`

/** The squares a straight move enters, in order (the start square is left out). */
export function pathSquares(from: Pos, to: Pos): Pos[] {
  const n = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))
  return Array.from({ length: n }, (_, i) => ({
    x: Math.round(from.x + ((to.x - from.x) * (i + 1)) / n),
    y: Math.round(from.y + ((to.y - from.y) * (i + 1)) / n),
  }))
}

/**
 * Cost of a straight move: 5 ft a square, 10 ft for difficult terrain. Walls block the move.
 * shortcut: the straight line is the only path tried; the DM moves around walls in steps.
 */
export function moveCost(from: Pos, to: Pos, terrain: Terrain = {}): { feet: number; blocked: boolean } {
  const steps = pathSquares(from, to)
  return {
    feet: steps.reduce((sum, p) => sum + (terrain[key(p)] === 'difficult' ? 2 : 1) * SQUARE_FT, 0),
    blocked: steps.some((p) => terrain[key(p)] === 'wall'),
  }
}

export const terrainAt = (terrain: Terrain | undefined, p: Pos) => terrain?.[key(p)]

export type AreaShape = 'sphere' | 'cylinder' | 'cone' | 'cube' | 'line'

/**
 * Squares covered by an area effect. Spheres and cylinders centre on the aim square; cones and
 * lines start at the caster and point at it; cubes start next to the caster on the aimed side.
 * A square counts when its centre is inside the shape.
 */
export function areaSquares(shape: AreaShape, sizeFt: number, caster: Pos, aim: Pos): Pos[] {
  const n = sizeFt / SQUARE_FT
  const out: Pos[] = []
  const dx = aim.x - caster.x
  const dy = aim.y - caster.y
  const len = Math.hypot(dx, dy) || 1
  const [ux, uy] = [dx / len, dy / len]
  for (let y = 0; y < GRID_H; y++)
    for (let x = 0; x < GRID_W; x++) {
      const px = x - caster.x
      const py = y - caster.y
      const along = px * ux + py * uy
      const across = Math.abs(px * uy - py * ux)
      let inside = false
      if (shape === 'sphere' || shape === 'cylinder') inside = Math.hypot(x - aim.x, y - aim.y) <= n
      // A cone is as wide as it is long at its far end: half-width = half the distance along it.
      else if (shape === 'cone') inside = along > 0 && along <= n + 0.01 && across <= along / 2 + 0.01
      else if (shape === 'line') inside = along > 0 && along <= n + 0.01 && across <= 0.5
      else {
        const sx = Math.sign(dx) || 1
        const sy = Math.sign(dy) || 1
        const ox = caster.x + (dx === 0 ? -Math.floor((n - 1) / 2) : sx)
        const oy = caster.y + (dy === 0 ? -Math.floor((n - 1) / 2) : sy)
        const inRange = (v: number, o: number, s: number) => (s > 0 ? v >= o && v < o + n : v <= o && v > o - n)
        inside = inRange(x, ox, dx === 0 ? 1 : sx) && inRange(y, oy, dy === 0 ? 1 : sy)
      }
      if (inside && !(x === caster.x && y === caster.y && shape !== 'sphere' && shape !== 'cylinder')) out.push({ x, y })
    }
  return out
}

/** Reads an area such as "20-ft. sphere" or "60-ft. cone". */
export function parseArea(text?: string): { shape: AreaShape; size: number } | null {
  const m = /(\d+)-ft\.? (sphere|cylinder|cone|cube|line)/i.exec(text ?? '')
  return m ? { size: Number(m[1]), shape: m[2].toLowerCase() as AreaShape } : null
}
