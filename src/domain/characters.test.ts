import { describe, expect, it } from 'vitest'
import {
  CHECKS,
  DEFAULT_ABILITIES,
  checkBonus,
  groupSucceeds,
  LEVEL_XP,
  attackBonus,
  canLevelUp,
  classSaveProfs,
  levelUpHp,
  modifier,
  normalizePc,
  passivePerception,
  profBonus,
  saveBonus,
  skillBonus,
} from './characters'
import type { PlayerCharacter } from './types'

const pc = (patch: Partial<PlayerCharacter> = {}): PlayerCharacter => ({
  id: 'pc',
  name: 'Test',
  player: '',
  className: 'Wizard',
  level: 1,
  ac: 12,
  hp: 8,
  maxHp: 8,
  tempHp: 0,
  initBonus: 0,
  abilities: { ...DEFAULT_ABILITIES, int: 16, con: 14, wis: 12, dex: 14 },
  saveProfs: ['int', 'wis'],
  skillProfs: [],
  expertSkills: [],
  inspiration: false,
  exhaustion: 0,
  xp: 0,
  weapons: [],
  hitDiceUsed: 0,
  slots: Array.from({ length: 9 }, () => ({ max: 0, used: 0 })),
  spells: [],
  notes: '',
  ...patch,
})

describe('ability modifiers and proficiency', () => {
  it('computes modifiers', () => {
    expect([1, 8, 9, 10, 11, 16, 20].map(modifier)).toEqual([-5, -1, -1, 0, 0, 3, 5])
  })

  it('raises proficiency every four levels', () => {
    expect([1, 4, 5, 8, 9, 13, 17, 20].map(profBonus)).toEqual([2, 2, 3, 3, 4, 5, 6, 6])
  })
})

describe('saves and skills', () => {
  it('adds proficiency only to proficient saves', () => {
    expect(saveBonus(pc(), 'int')).toBe(5)
    expect(saveBonus(pc(), 'con')).toBe(2)
  })

  it('doubles proficiency with expertise, but only when proficient', () => {
    expect(skillBonus(pc(), 'arcana')).toBe(3)
    expect(skillBonus(pc({ skillProfs: ['arcana'] }), 'arcana')).toBe(5)
    expect(skillBonus(pc({ skillProfs: ['arcana'], expertSkills: ['arcana'] }), 'arcana')).toBe(7)
    expect(skillBonus(pc({ expertSkills: ['arcana'] }), 'arcana')).toBe(3)
  })

  it('subtracts 2 per exhaustion level from checks, saves and attacks', () => {
    const tired = pc({ exhaustion: 2 })
    expect(skillBonus(tired, 'arcana')).toBe(-1)
    expect(saveBonus(tired, 'int')).toBe(1)
    const dagger = { id: 'w', name: 'Dagger', ability: 'dex' as const, proficient: true, damage: '1d4' }
    expect(attackBonus(pc(), dagger)).toBe(4)
    expect(attackBonus(tired, dagger)).toBe(0)
    expect(attackBonus(pc(), { ...dagger, proficient: false })).toBe(2)
  })

  it('derives passive Perception from the Perception bonus, ignoring exhaustion', () => {
    expect(passivePerception(pc())).toBe(11)
    expect(passivePerception(pc({ skillProfs: ['perception'] }))).toBe(13)
    expect(passivePerception(pc({ skillProfs: ['perception'], exhaustion: 3 }))).toBe(13)
  })

  it('reads saving throw proficiencies from the class preset', () => {
    expect(classSaveProfs('wizard')).toEqual(['int', 'wis'])
    expect(classSaveProfs('Homebrew')).toEqual([])
  })
})

describe('levelling', () => {
  it('has 20 increasing XP thresholds', () => {
    expect(LEVEL_XP).toHaveLength(20)
    expect(LEVEL_XP.every((v, i) => i === 0 || v > LEVEL_XP[i - 1])).toBe(true)
  })

  it('allows level-up at the threshold and never past 20', () => {
    expect(canLevelUp(pc({ xp: 299 }))).toBe(false)
    expect(canLevelUp(pc({ xp: 300 }))).toBe(true)
    expect(canLevelUp(pc({ level: 20, xp: 999999 }))).toBe(false)
  })

  it('gains average hit die + CON on level-up, at least 1', () => {
    expect(levelUpHp(pc())).toBe(6) // d6 -> 4, CON +2
    expect(levelUpHp(pc({ className: 'Barbarian' }))).toBe(9) // d12 -> 7, CON +2
    expect(levelUpHp(pc({ abilities: { ...DEFAULT_ABILITIES, con: 1 } }))).toBe(1)
  })
})

describe('normalizePc', () => {
  it('fills in fields missing from older saves', () => {
    const old = {
      id: 'x', name: 'Old', player: '', className: 'cleric', level: 1, ac: 16, hp: 10, maxHp: 10, tempHp: 0,
      initBonus: 0, passivePerception: 10, slots: [], notes: '',
    } as unknown as PlayerCharacter
    const n = normalizePc(old)
    expect(n.abilities).toEqual(DEFAULT_ABILITIES)
    expect(n.saveProfs).toEqual(['wis', 'cha'])
    expect(n).toMatchObject({ spells: [], skillProfs: [], expertSkills: [], weapons: [], hitDiceUsed: 0, exhaustion: 0, xp: 0, inspiration: false })
  })

  it('keeps existing values', () => {
    const n = normalizePc(pc({ xp: 450, exhaustion: 1, inspiration: true, skillProfs: ['stealth'] }))
    expect(n).toMatchObject({ xp: 450, exhaustion: 1, inspiration: true, skillProfs: ['stealth'] })
  })
})

describe('checks', () => {
  const find = (id: string) => CHECKS.find((c) => c.id === id)!

  it('uses the plain modifier for ability checks and the skill or save bonus otherwise', () => {
    expect(checkBonus(pc(), find('ability:int'))).toBe(3)
    expect(checkBonus(pc({ exhaustion: 1 }), find('ability:int'))).toBe(1)
    expect(checkBonus(pc({ skillProfs: ['arcana'] }), find('skill:arcana'))).toBe(5)
    expect(checkBonus(pc(), find('save:int'))).toBe(5)
    expect(CHECKS).toHaveLength(6 + 18 + 6)
  })

  it('passes a group check when at least half succeed', () => {
    expect(groupSucceeds(2, 4)).toBe(true)
    expect(groupSucceeds(1, 3)).toBe(false)
    expect(groupSucceeds(0, 0)).toBe(false)
  })
})
