import { describe, expect, it } from 'vitest'
import {
  applyDamage,
  applyHeal,
  applyTempHp,
  concentrationDc,
  emptyCombat,
  makeCombatant,
  nextTurn,
  removeCombatant,
  sortCombatants,
  startCombat,
} from './combat'
import { roll } from './dice'
import type { CombatState } from './types'

/** Returns each value in turn as a die face on a die with `sides` sides. */
const fixed = (sides: number, faces: number[]) => {
  let i = 0
  return () => (faces[i++ % faces.length] - 1) / sides
}

const fight = (): CombatState => ({
  ...emptyCombat,
  combatants: [
    makeCombatant({ name: 'Goblin', initiative: 12, maxHp: 7 }),
    makeCombatant({ name: 'Aria', kind: 'pc', initiative: 18, maxHp: 20 }),
    makeCombatant({ name: 'Orc', initiative: 5, maxHp: 15 }),
  ],
})

const turnName = (s: CombatState) => s.combatants.find((c) => c.id === s.turnId)?.name

describe('dice', () => {
  it('rolls simple expressions', () => {
    expect(roll('2d6+3', fixed(6, [4, 2]))).toMatchObject({ total: 9, detail: '[4, 2] + 3' })
    expect(roll('d20 - 1', fixed(20, [15])).total).toBe(14)
  })

  it('keeps highest and lowest', () => {
    expect(roll('2d20kh1+2', fixed(20, [3, 17]))).toMatchObject({ total: 19, detail: '[(3), 17] + 2' })
    expect(roll('2d20kl1', fixed(20, [3, 17])).total).toBe(3)
    expect(roll('4d6kh3', fixed(6, [6, 1, 5, 4])).total).toBe(15)
  })

  it('stays within range with real randomness', () => {
    for (let i = 0; i < 200; i++) {
      const { total } = roll('3d8')
      expect(total).toBeGreaterThanOrEqual(3)
      expect(total).toBeLessThanOrEqual(24)
    }
  })

  it('rejects bad input', () => {
    for (const bad of ['', 'abc', '2d', '2d6+', 'd0', '500d6', '2d6kh3', '2d6 foo']) {
      expect(() => roll(bad), bad).toThrow()
    }
  })
})

describe('turn order', () => {
  it('sorts by initiative, then bonus, then name', () => {
    const list = [
      makeCombatant({ name: 'B', initiative: 10, initBonus: 1 }),
      makeCombatant({ name: 'A', initiative: 10, initBonus: 1 }),
      makeCombatant({ name: 'C', initiative: 10, initBonus: 3 }),
      makeCombatant({ name: 'D', initiative: 15 }),
    ]
    expect(sortCombatants(list).map((c) => c.name)).toEqual(['D', 'C', 'A', 'B'])
  })

  it('cycles through combatants and counts rounds', () => {
    let s = startCombat(fight())
    expect([turnName(s), s.round]).toEqual(['Aria', 1])
    s = nextTurn(s)
    expect(turnName(s)).toBe('Goblin')
    s = nextTurn(s)
    expect([turnName(s), s.round]).toEqual(['Orc', 1])
    s = nextTurn(s)
    expect([turnName(s), s.round]).toEqual(['Aria', 2])
  })

  it('skips defeated monsters but not downed PCs', () => {
    let s = startCombat(fight())
    s = {
      ...s,
      combatants: s.combatants.map((c) => (c.name === 'Orc' ? c : applyDamage(c, 99))),
    }
    s = nextTurn(s) // Goblin is dead -> Orc
    expect(turnName(s)).toBe('Orc')
    s = nextTurn(s) // Aria is down but still rolls death saves
    expect([turnName(s), s.round]).toEqual(['Aria', 2])
  })

  it('does nothing before combat starts', () => {
    const s = fight()
    expect(nextTurn(s)).toBe(s)
    expect(startCombat(emptyCombat)).toBe(emptyCombat)
  })

  it('passes the turn on when the active combatant is removed', () => {
    let s = startCombat(fight())
    s = removeCombatant(s, s.turnId!)
    expect([turnName(s), s.round, s.combatants.length]).toEqual(['Goblin', 1, 2])
    s = nextTurn(s) // Orc, last in order
    s = removeCombatant(s, s.turnId!)
    expect([turnName(s), s.round]).toEqual(['Goblin', 2])
    s = removeCombatant(s, s.turnId!)
    expect(s).toEqual(emptyCombat)
  })

  it('counts timed conditions down at the end of the creature’s own turn', () => {
    let s = startCombat(fight())
    s = {
      ...s,
      combatants: s.combatants.map((c) =>
        c.name === 'Aria'
          ? {
              ...c,
              conditions: [
                { id: '1', name: 'Poisoned', roundsLeft: 2 },
                { id: '2', name: 'Prone', roundsLeft: null },
              ],
            }
          : c,
      ),
    }
    const conds = () => s.combatants.find((c) => c.name === 'Aria')!.conditions.map((k) => k.name)
    s = nextTurn(s)
    expect(conds()).toEqual(['Poisoned', 'Prone'])
    s = nextTurn(nextTurn(s)) // other creatures' turns don't tick Aria's conditions
    expect(conds()).toEqual(['Poisoned', 'Prone'])
    s = nextTurn(s)
    expect(conds()).toEqual(['Prone'])
  })
})

describe('hit points', () => {
  const base = makeCombatant({ name: 'X', maxHp: 20 })

  it('temp HP absorbs damage first', () => {
    const c = applyDamage({ ...base, tempHp: 5 }, 8)
    expect([c.hp, c.tempHp]).toEqual([17, 0])
    const d = applyDamage({ ...base, tempHp: 5 }, 3)
    expect([d.hp, d.tempHp]).toEqual([20, 2])
  })

  it('clamps at 0 and at max', () => {
    expect(applyDamage(base, 500).hp).toBe(0)
    expect(applyHeal({ ...base, hp: 15 }, 500).hp).toBe(20)
    expect(applyDamage(base, -5)).toBe(base)
  })

  it('temp HP takes the larger value instead of stacking', () => {
    expect(applyTempHp({ ...base, tempHp: 5 }, 3).tempHp).toBe(5)
    expect(applyTempHp({ ...base, tempHp: 5 }, 8).tempHp).toBe(8)
  })

  it('healing clears death saves; dropping to 0 breaks concentration', () => {
    const down = { ...base, hp: 0, deathSaves: { successes: 1, failures: 2 } }
    expect(applyHeal(down, 1).deathSaves).toEqual({ successes: 0, failures: 0 })
    expect(applyDamage({ ...base, concentrating: true }, 5).concentrating).toBe(true)
    expect(applyDamage({ ...base, concentrating: true }, 20).concentrating).toBe(false)
  })

  it('computes concentration DC', () => {
    expect(concentrationDc(7)).toBe(10)
    expect(concentrationDc(31)).toBe(15)
  })
})
