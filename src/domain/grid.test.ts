import { describe, expect, it } from 'vitest'
import { makeCombatant } from './combat'
import { areaSquares, distanceFt, moveCost, movementLeft, opportunityAttackers, parseArea, placeAll } from './grid'

describe('battle grid', () => {
  it('counts diagonals as 5 ft and tracks movement left', () => {
    expect(distanceFt({ x: 0, y: 0 }, { x: 3, y: 2 })).toBe(15)
    const c = makeCombatant({ name: 'A', moved: 20 })
    expect(movementLeft(c)).toBe(10)
    expect(movementLeft({ ...c, dashed: true })).toBe(40)
  })

  it('finds opportunity attacks when leaving a hostile reach', () => {
    const hero = makeCombatant({ name: 'Hero', kind: 'pc', pos: { x: 5, y: 5 } })
    const goblin = makeCombatant({ name: 'Goblin', pos: { x: 6, y: 5 } })
    const ally = makeCombatant({ name: 'Ally', kind: 'pc', pos: { x: 4, y: 5 } })
    const all = [hero, goblin, ally]
    expect(opportunityAttackers(hero, hero.pos!, { x: 3, y: 5 }, all).map((c) => c.name)).toEqual(['Goblin'])
    expect(opportunityAttackers(hero, hero.pos!, { x: 6, y: 6 }, all)).toEqual([])
    expect(opportunityAttackers({ ...hero, disengaged: true }, hero.pos!, { x: 3, y: 5 }, all)).toEqual([])
  })

  it('places unplaced creatures on free squares', () => {
    const placed = placeAll([makeCombatant({ name: 'A', kind: 'pc' }), makeCombatant({ name: 'B', kind: 'pc' })])
    expect(placed[0].pos).not.toEqual(placed[1].pos)
  })
})

describe('terrain and areas', () => {
  it('charges double for difficult terrain and stops at walls', () => {
    expect(moveCost({ x: 0, y: 0 }, { x: 3, y: 0 }, { '1,0': 'difficult' })).toEqual({ feet: 20, blocked: false })
    expect(moveCost({ x: 0, y: 0 }, { x: 3, y: 0 }, { '2,0': 'wall' }).blocked).toBe(true)
    expect(moveCost({ x: 0, y: 0 }, { x: 2, y: 2 }).feet).toBe(10)
  })

  it('covers the right squares for spheres, cones and lines', () => {
    const sphere = areaSquares('sphere', 5, { x: 0, y: 0 }, { x: 10, y: 5 })
    expect(sphere).toHaveLength(5)
    const cone = areaSquares('cone', 15, { x: 5, y: 5 }, { x: 8, y: 5 })
    expect(cone).toContainEqual({ x: 6, y: 5 })
    expect(cone).toContainEqual({ x: 8, y: 6 })
    expect(cone).not.toContainEqual({ x: 6, y: 7 })
    expect(cone).not.toContainEqual({ x: 4, y: 5 })
    const line = areaSquares('line', 20, { x: 0, y: 0 }, { x: 10, y: 0 })
    expect(line.map((p) => p.x)).toEqual([1, 2, 3, 4])
    expect(parseArea('60-ft. cone')).toEqual({ shape: 'cone', size: 60 })
  })
})
