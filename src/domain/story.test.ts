import { describe, expect, it } from 'vitest'
import { DEFAULT_ABILITIES, normalizePc } from './characters'
import {
  describeCheck,
  mergeAdventure,
  normalizeScene,
  parseAdventure,
  rollGroupCheck,
  toAdventurePack,
  type StoryData,
} from './story'
import type { AdventurePack, PlayerCharacter, SceneCheck } from './types'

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

const pack = (): AdventurePack => ({
  app: 'dndmachine-adventure',
  version: 1,
  name: 'Test adventure',
  scenes: [
    normalizeScene({ id: 's1', title: 'Cellar', encounterId: 'e1', npcIds: ['n1'], lootIds: ['l1'], checks: [check()], done: true }),
    normalizeScene({ id: 's2', title: 'Corridor' }),
  ],
  encounters: [{ id: 'e1', name: 'Giant Rats', notes: '', monsters: [{ id: 'm1', name: 'Giant Rat', count: 8, maxHp: 7, ac: 12, initBonus: 2 }] }],
  npcs: [{ id: 'n1', name: 'Glowkindle', role: 'Gnome', notes: '' }],
  loot: [{ id: 'l1', name: 'Wizard’s spellbook', qty: 1, holder: 'Not found yet' }],
})

const empty = (): StoryData => ({ scenes: [], encounters: [], npcs: [], loot: [] })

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

describe('adventure files', () => {
  it('rejects files that are not adventures', () => {
    expect(parseAdventure('nope')).toBe('That file is not valid JSON.')
    expect(parseAdventure('{"app":"dndmachine"}')).toBe('That file is not a DnD Machine adventure.')
    expect(parseAdventure('{"app":"dndmachine-adventure","scenes":[]}')).toBe('That adventure has no scenes.')
  })

  it('fills in missing scene fields', () => {
    const parsed = parseAdventure('{"app":"dndmachine-adventure","scenes":[{"title":"Only a title","checks":[{"dc":12}]}]}')
    expect(typeof parsed).toBe('object')
    const scene = (parsed as AdventurePack).scenes[0]
    expect(scene).toMatchObject({ title: 'Only a title', dmNotes: '', encounterId: '', npcIds: [], lootIds: [], done: false })
    expect(scene.checks[0]).toMatchObject({ dc: 12, roll: null, damage: '', label: '' })
    expect(scene.id).toBeTruthy()
  })

  it('adds everything to an empty session with fresh ids and working links', () => {
    const merged = mergeAdventure(empty(), pack())
    expect(merged.summary).toEqual({ scenesAdded: 2, scenesSkipped: 0, encountersAdded: 1, npcsAdded: 1, lootAdded: 1 })
    const cellar = merged.scenes[0]
    expect(cellar.id).not.toBe('s1')
    expect(cellar.done).toBe(false)
    expect(cellar.encounterId).toBe(merged.encounters[0].id)
    expect(cellar.encounterId).not.toBe('e1')
    expect(cellar.npcIds).toEqual([merged.npcs[0].id])
    expect(cellar.lootIds).toEqual([merged.loot[0].id])
  })

  it('reuses items that already exist under the same name', () => {
    const session: StoryData = {
      scenes: [],
      encounters: [{ id: 'mine', name: '  giant rats ', notes: 'my notes', monsters: [] }],
      npcs: [{ id: 'gk', name: 'Glowkindle', role: '', notes: '' }],
      loot: [{ id: 'book', name: "Wizard's spellbook", qty: 1, holder: 'Party' }],
    }
    const merged = mergeAdventure(session, pack())
    expect(merged.summary).toMatchObject({ encountersAdded: 0, npcsAdded: 0, lootAdded: 0 })
    expect(merged.encounters).toHaveLength(1)
    expect(merged.encounters[0].notes).toBe('my notes')
    expect(merged.scenes[0]).toMatchObject({ encounterId: 'mine', npcIds: ['gk'], lootIds: ['book'] })
  })

  it('skips scenes that are already in the session', () => {
    const once = mergeAdventure(empty(), pack())
    const twice = mergeAdventure(once, pack())
    expect(twice.summary).toEqual({ scenesAdded: 0, scenesSkipped: 2, encountersAdded: 0, npcsAdded: 0, lootAdded: 0 })
    expect(twice.scenes).toHaveLength(2)
  })

  it('exports only what the scenes use and round-trips', () => {
    const session = mergeAdventure(empty(), pack())
    session.npcs.push({ id: 'extra', name: 'Unrelated', role: '', notes: '' })
    session.scenes[0].done = true
    const out = toAdventurePack('Copy', session)
    expect(out.npcs.map((n) => n.name)).toEqual(['Glowkindle'])
    expect(out.scenes.every((s) => !s.done)).toBe(true)
    const back = parseAdventure(JSON.stringify(out))
    expect(typeof back).toBe('object')
    const again = mergeAdventure(empty(), back as AdventurePack)
    expect(again.scenes.map((s) => s.title)).toEqual(['Cellar', 'Corridor'])
    expect(again.scenes[0].encounterId).toBe(again.encounters[0].id)
  })
})
