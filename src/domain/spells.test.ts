import { describe, expect, it } from 'vitest'
import { availableSpells, hitsOnCast, SPELLS, canAddSpell, spellAllowance, classSlots, findSpell, maxSpellLevel, slotsForLevel, spellDamage, spellHealing } from './spells'

describe('SRD spells', () => {
  it('scales cantrips with character level and spells with slot level', () => {
    const bolt = findSpell('fire bolt')!
    expect(spellDamage(bolt, 4)).toBe('1d10')
    expect(spellDamage(bolt, 5)).toBe('2d10')
    expect(spellDamage(bolt, 17)).toBe('4d10')
    const fireball = findSpell('Fireball')!
    expect(spellDamage(fireball, 5)).toBe('8d6')
    expect(spellDamage(fireball, 9, 5)).toBe('10d6')
    expect(spellDamage(findSpell('Spiritual Weapon')!, 3, 2, 3)).toBe('1d8+3')
    expect(spellHealing(findSpell('Cure Wounds')!, 2, 3)).toBe('2d8+3')
  })

  it('uses the class tables for slots and the spells a character can cast', () => {
    expect(classSlots('wizard', 3)?.slice(0, 2)).toEqual([4, 2])
    expect(classSlots('Paladin', 1)?.[0]).toBe(0)
    expect(classSlots('Fighter', 5)).toBeNull()
    expect(maxSpellLevel('Wizard', 5)).toBe(3)
    expect(slotsForLevel('Wizard', 3, [{ max: 2, used: 2 }])[0]).toEqual({ max: 4, used: 2 })
    const wiz = availableSpells('Wizard', 1)
    expect(wiz.some((s) => s.name === 'Magic Missile')).toBe(true)
    expect(wiz.some((s) => s.level > 1)).toBe(false)
    expect(availableSpells('Paladin', 1)).toHaveLength(0)
  })

  it('limits cantrips and spells by class', () => {
    const base = { className: 'Druid', level: 1, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 14, cha: 10 }, slots: [], spells: [] as { id: string; name: string; level: number; prepared: boolean }[] }
    const druid = base as unknown as Parameters<typeof spellAllowance>[0]
    expect(spellAllowance(druid)).toMatchObject({ cantrips: 2, limit: 3, label: 'prepares' })
    const two = { ...druid, spells: [0, 0].map((l, i) => ({ id: `${i}`, name: `c${i}`, level: l, prepared: false })) }
    expect(canAddSpell(two, 0)).toBe(false)
    expect(canAddSpell(two, 1)).toBe(true)
    expect(spellAllowance({ ...druid, className: 'Wizard', level: 3 })).toMatchObject({ limit: 10, label: 'spellbook' })
    expect(spellAllowance({ ...druid, className: 'Bard', level: 1 })).toMatchObject({ limit: 4, label: 'knows' })
    expect(canAddSpell({ ...druid, className: 'Fighter' }, 1)).toBe(true)
  })

  it('only lets a damage spell skip the attack roll and save when it always hits', () => {
    const free = SPELLS.filter((x) => x.damage && !x.attack && !x.save)
    expect(free.filter(hitsOnCast).map((x) => x.name)).toEqual(['Magic Missile'])
    expect(findSpell('Scorching Ray')!.attack).toBe('ranged')
    expect(findSpell('Call Lightning')!.save).toBe('dex')
  })
})
