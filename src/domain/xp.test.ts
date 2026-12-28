import { describe, expect, it } from 'vitest'
import { makeCombatant, rollRecharges } from './combat'
import { rateEncounter, statsXp, xpShare } from './xp'

describe('encounter XP', () => {
  it('rates encounters with the group multiplier', () => {
    // Four level-1 characters (easy 100, medium 200, hard 300, deadly 400) against 4 goblins: 200 XP x2 = 400.
    expect(rateEncounter([50, 50, 50, 50], [1, 1, 1, 1])).toMatchObject({ xp: 200, adjusted: 400, difficulty: 'deadly' })
    expect(rateEncounter([50], [1, 1, 1, 1])?.difficulty).toBe('trivial')
    // Two characters: one step up, so a single monster counts x1.5.
    expect(rateEncounter([100], [1, 1])?.multiplier).toBe(1.5)
    expect(rateEncounter([], [1])).toBeNull()
  })

  it('reads XP from stats and splits it', () => {
    expect(statsXp('CR 5 (1,800 XP) · STR 10')).toBe(1800)
    expect(statsXp('')).toBe(0)
    expect(xpShare(250, 3)).toBe(83)
  })

  it('recharges abilities on a high enough d6', () => {
    const c = makeCombatant({ name: 'Dragon', spent: { 'Fire breath': 5 } })
    expect(rollRecharges(c, () => 0.99).c.spent).toEqual({})
    expect(rollRecharges(c, () => 0).c.spent).toEqual({ 'Fire breath': 5 })
  })
})
