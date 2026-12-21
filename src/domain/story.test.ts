import { describe, expect, it } from 'vitest'
import { DEFAULT_ABILITIES, normalizePc } from './characters'
import { describeCheck, normalizeScene, rollGroupCheck } from './story'
import type { PlayerCharacter, SceneCheck } from './types'

const pc = (name: string, patch: Partial<PlayerCharacter> = {}) =>
  normalizePc({ id: name, name, className: '', level: 1, abilities: { ...DEFAULT_ABILITIES }, ...patch } as PlayerCharacter)

const check = (patch: Partial<SceneCheck> = {}): SceneCheck => ({
  id: 'c',
  label: 'Spot the rats',
  dc: 10,
  roll: { kind: 'skill', skill: 'perception' },
  damage: '',
  note: '',
  ...patch,
})

/** An rng that makes every d20 land on the given face. */
const always = (face: number) => () => (face - 1) / 20

describe('scene checks', () => {
  it('describes skills, saves and ability checks', () => {
    expect(describeCheck(check())).toBe('DC 10 Wisdom (Perception)')
    expect(describeCheck(check({ dc: 12, roll: { kind: 'save', ability: 'dex' } }))).toBe('DC 12 Dexterity save')
    expect(describeCheck(check({ dc: 12, roll: { kind: 'ability', ability: 'str' } }))).toBe('DC 12 Strength check')
    expect(describeCheck(check({ dc: 15, roll: null }))).toBe('DC 15')
  })

  it('rolls once per character and compares against the DC', () => {
    const party = [
      pc('Keen', { abilities: { ...DEFAULT_ABILITIES, wis: 14 }, skillProfs: ['perception'] }),
      pc('Dull', { abilities: { ...DEFAULT_ABILITIES, wis: 8 } }),
    ]
    const results = rollGroupCheck(party, check(), always(7))
    expect(results.map((r) => [r.name, r.die, r.bonus, r.total, r.pass])).toEqual([
      ['Keen', 7, 4, 11, true],
      ['Dull', 7, -1, 6, false],
    ])
  })

  it('uses save proficiency, plain ability modifiers and exhaustion', () => {
    const hero = pc('Hero', { abilities: { ...DEFAULT_ABILITIES, dex: 16, str: 12 }, saveProfs: ['dex'], exhaustion: 1 })
    expect(rollGroupCheck([hero], check({ roll: { kind: 'save', ability: 'dex' } }), always(10))[0].bonus).toBe(3)
    expect(rollGroupCheck([hero], check({ roll: { kind: 'ability', ability: 'str' } }), always(10))[0].bonus).toBe(-1)
  })

  it('gives no results for checks without a roll', () => {
    expect(rollGroupCheck([pc('A')], check({ roll: null }))).toEqual([])
  })
})

describe('scene defaults', () => {
  it('fills in missing scene fields', () => {
    const scene = normalizeScene({ title: 'Only a title', checks: [{ dc: 12 }] })
    expect(scene).toMatchObject({ title: 'Only a title', dmNotes: '', encounterId: '', npcIds: [], lootIds: [], done: false })
    expect(scene.checks[0]).toMatchObject({ dc: 12, roll: null, damage: '', label: '' })
    expect(scene.id).toBeTruthy()
  })
})
