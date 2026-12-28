import { describe, expect, it } from 'vitest'
import { adjustDamage, attackOutcome, critDice, parseDefenses, parseStats, saveDamage } from './attacks'
import { findMonsterPreset, monsterStats, withClassLevels } from './monsters'

describe('stats text', () => {
  it('reads scores, attacks and save effects from a preset', () => {
    const goblin = parseStats(monsterStats(findMonsterPreset('Goblin')!))
    expect(goblin.scores?.dex).toBe(14)
    expect(goblin.attacks).toEqual([
      { name: 'Scimitar', bonus: 4, damage: '1d6+2', type: 'slashing' },
      { name: 'Shortbow', bonus: 4, damage: '1d6+2', type: 'piercing' },
    ])
    const dragon = parseStats(monsterStats(findMonsterPreset('Adult Red Dragon')!))
    expect(dragon.attacks[0]).toMatchObject({ name: 'Bite', bonus: 14, damage: '2d10+8', extra: '2d6 fire' })
    expect(dragon.attacks[1].name).toBe('Claws')
    expect(dragon.saves[0]).toMatchObject({ name: 'Fire breath', dc: 21, ability: 'dex', damage: '18d6', half: true })
  })

  it('adds class levels and spellcasting to a monster', () => {
    const r = withClassLevels(findMonsterPreset('Goblin')!, 'Ranger', 3)!
    expect(r.maxHp).toBe(7 + 3 * 6)
    const stats = parseStats(r.stats)
    expect(stats.casting).toEqual({ dc: 9, attack: 1 })
    expect(stats.spells.length).toBeGreaterThan(0)
    const wizard = parseStats(withClassLevels(findMonsterPreset('Goblin')!, 'Wizard', 3)!.stats)
    expect(wizard.spells.slice(0, 2)).toEqual(['Acid Splash', 'Chill Touch'])
    expect(withClassLevels(findMonsterPreset('Goblin')!, 'Fighter', 2)!.stats).not.toContain('Spellcasting')
  })
})

describe('attacks and saves', () => {
  it('resolves hits, crits and misses', () => {
    expect(attackOutcome(20, 5, 30)).toBe('crit')
    expect(attackOutcome(1, 30, 10)).toBe('miss')
    expect(attackOutcome(10, 15, 15)).toBe('hit')
    expect(attackOutcome(10, 14, 15)).toBe('miss')
    expect(critDice('2d6+3')).toBe('4d6+3')
    expect(critDice('d8')).toBe('2d8')
    expect(saveDamage(9, true, true)).toBe(4)
    expect(saveDamage(9, true, false)).toBe(0)
  })
})

describe('damage types', () => {
  it('reads defences and applies them', () => {
    const skeleton = parseDefenses(monsterStats(findMonsterPreset('Skeleton')!))
    expect(skeleton).toEqual({ immune: ['poison'], resist: [], vulnerable: ['bludgeoning'] })
    const swarm = parseDefenses(monsterStats(findMonsterPreset('Swarm of Rats')!), 'immune fire')
    expect(swarm.resist).toEqual(['bludgeoning', 'piercing', 'slashing'])
    expect(swarm.immune).toEqual(['fire'])
    expect(adjustDamage(9, 'slashing', swarm).damage).toBe(4)
    expect(adjustDamage(9, 'fire', swarm).damage).toBe(0)
    expect(adjustDamage(9, 'bludgeoning', skeleton).damage).toBe(18)
    expect(adjustDamage(9, undefined, skeleton).damage).toBe(9)
  })

  it('types attacks and reads recharge, areas and legendary actions', () => {
    const goblin = parseStats(monsterStats(findMonsterPreset('Goblin')!))
    expect(goblin.attacks.map((a) => a.type)).toEqual(['slashing', 'piercing'])
    expect(goblin.bonusActions).toEqual(['Disengage or Hide as a bonus action'])
    const ghost = parseStats(monsterStats(findMonsterPreset('Ghost')!))
    expect(ghost.attacks[0].type).toBe('necrotic')
    const dragon = parseStats(monsterStats(findMonsterPreset('Adult Red Dragon')!))
    expect(dragon.saves[0]).toMatchObject({ type: 'fire', recharge: 5, area: '60-ft. cone' })
    expect(dragon.legendary).toBe(3)
    expect(dragon.legendaryResist).toBe(3)
  })
})
