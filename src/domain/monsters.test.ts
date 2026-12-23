import { describe, expect, it } from 'vitest'
import { findMonsterPreset, MONSTER_PRESETS, monsterInitBonus, monsterStats } from './monsters'

describe('monster presets', () => {
  it('finds a preset by name, ignoring case and spaces', () => {
    expect(findMonsterPreset('  goblin ')?.name).toBe('Goblin')
    expect(findMonsterPreset('Beholder')).toBeUndefined()
  })

  it('derives initiative from DEX and builds the stat text', () => {
    const goblin = findMonsterPreset('Goblin')!
    expect(monsterInitBonus(goblin)).toBe(2)
    expect(monsterStats(goblin)).toBe(
      'CR 1/4 (50 XP) · STR 8 · DEX 14 · CON 10 · INT 10 · WIS 8 · CHA 8\n' +
        'Attacks: Scimitar +4, 5 (1d6+2); shortbow +4, 5 (1d6+2)\n' +
        'Special: Disengage or Hide as a bonus action. Darkvision 60 ft.',
    )
  })

  it('has unique names and an XP value for every CR', () => {
    expect(new Set(MONSTER_PRESETS.map((p) => p.name)).size).toBe(MONSTER_PRESETS.length)
    for (const p of MONSTER_PRESETS) expect(monsterStats(p)).not.toContain('undefined')
  })
})
