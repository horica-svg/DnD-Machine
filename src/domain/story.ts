import { ABILITIES, SKILLS, exhaustionPenalty, modifier, saveBonus, skillBonus } from './characters'
import { newId } from './combat'
import { rollDie, type Rng } from './dice'
import type { AdventurePack, Encounter, Id, LootItem, Npc, PlayerCharacter, Scene, SceneCheck, SceneRoll } from './types'

/** The story-related part of a session. */
export interface StoryData {
  scenes: Scene[]
  encounters: Encounter[]
  npcs: Npc[]
  loot: LootItem[]
}

const abilityName = (key: string) => ABILITIES.find((a) => a.key === key)?.name ?? key

/** "Wisdom (Perception)", "Dexterity save" or "Strength check". */
export function describeRoll(roll: SceneRoll | null): string {
  if (!roll) return ''
  if (roll.kind === 'save') return `${abilityName(roll.ability)} save`
  if (roll.kind === 'ability') return `${abilityName(roll.ability)} check`
  const skill = SKILLS.find((s) => s.key === roll.skill)
  return skill ? `${abilityName(skill.ability)} (${skill.name})` : roll.skill
}

/** "DC 10 Wisdom (Perception)". Empty for an effect with no roll and no DC (damage only). */
export const describeCheck = (check: SceneCheck) =>
  !check.roll && check.dc <= 0 ? '' : `DC ${check.dc} ${describeRoll(check.roll)}`.trim()

export function rollBonus(pc: PlayerCharacter, roll: SceneRoll): number {
  if (roll.kind === 'save') return saveBonus(pc, roll.ability)
  if (roll.kind === 'skill') return skillBonus(pc, roll.skill)
  return modifier(pc.abilities[roll.ability]) - exhaustionPenalty(pc)
}

export interface CheckResult {
  pcId: Id
  name: string
  die: number
  bonus: number
  total: number
  pass: boolean
}

/** Rolls a check once for every party member. Checks without a roll give no results. */
export function rollGroupCheck(party: PlayerCharacter[], check: SceneCheck, rng: Rng = Math.random): CheckResult[] {
  const roll = check.roll
  if (!roll) return []
  return party.map((pc) => {
    const die = rollDie(20, rng)
    const bonus = rollBonus(pc, roll)
    return { pcId: pc.id, name: pc.name || 'Unnamed hero', die, bonus, total: die + bonus, pass: die + bonus >= check.dc }
  })
}

/** Names match when they differ only in case, spacing or curly vs straight quotes. */
const nameKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()

/** Fills in anything a hand-written scene left out. */
export function normalizeScene(input: unknown): Scene {
  const s = (input ?? {}) as Partial<Scene>
  return {
    id: s.id || newId(),
    title: s.title ?? '',
    dmNotes: s.dmNotes ?? '',
    checks: (Array.isArray(s.checks) ? (s.checks as Partial<SceneCheck>[]) : []).map((c) => ({
      id: c.id || newId(),
      label: c.label ?? '',
      dc: typeof c.dc === 'number' ? c.dc : 10,
      roll: c.roll ?? null,
      damage: c.damage ?? '',
      note: c.note ?? '',
    })),
    encounterId: s.encounterId ?? '',
    npcIds: Array.isArray(s.npcIds) ? s.npcIds : [],
    lootIds: Array.isArray(s.lootIds) ? s.lootIds : [],
    pdfRef: s.pdfRef ?? '',
    done: s.done === true,
  }
}

/** Reads an adventure file. Returns an error message when it is not usable. */
export function parseAdventure(json: string): AdventurePack | string {
  let data: Partial<AdventurePack>
  try {
    data = JSON.parse(json)
  } catch {
    return 'That file is not valid JSON.'
  }
  if (!data || data.app !== 'dndmachine-adventure') return 'That file is not a DnD Machine adventure.'
  if (!Array.isArray(data.scenes) || data.scenes.length === 0) return 'That adventure has no scenes.'
  return {
    app: 'dndmachine-adventure',
    version: 1,
    name: typeof data.name === 'string' ? data.name : 'Adventure',
    scenes: data.scenes.map(normalizeScene),
    encounters: Array.isArray(data.encounters) ? data.encounters : [],
    npcs: Array.isArray(data.npcs) ? data.npcs : [],
    loot: Array.isArray(data.loot) ? data.loot : [],
  }
}

export interface MergeSummary {
  scenesAdded: number
  scenesSkipped: number
  encountersAdded: number
  npcsAdded: number
  lootAdded: number
}

/**
 * Adds an adventure to a session without replacing anything.
 * Encounters, NPCs and loot that already exist under the same name are reused, and scenes
 * whose title already exists are skipped, so importing the same adventure twice is harmless.
 */
export function mergeAdventure(session: StoryData, pack: AdventurePack): StoryData & { summary: MergeSummary } {
  /** Maps each pack item to a session item: an existing one with the same name, or a fresh copy. */
  const link = <T extends { id: Id; name: string }>(existing: T[], incoming: T[], copy: (item: T) => T) => {
    const list = [...existing]
    const ids = new Map<Id, Id>()
    let added = 0
    for (const item of incoming) {
      const match = list.find((x) => nameKey(x.name) === nameKey(item.name))
      if (match) {
        ids.set(item.id, match.id)
      } else {
        const fresh = copy(item)
        list.push(fresh)
        ids.set(item.id, fresh.id)
        added++
      }
    }
    return { list, ids, added }
  }

  const encounters = link(session.encounters, pack.encounters, (e) => ({
    ...e,
    id: newId(),
    monsters: e.monsters.map((m) => ({ ...m, id: newId() })),
  }))
  const npcs = link(session.npcs, pack.npcs, (n) => ({ ...n, id: newId() }))
  const loot = link(session.loot, pack.loot, (l) => ({ ...l, id: newId() }))

  const titles = new Set(session.scenes.map((s) => nameKey(s.title)))
  const fresh = pack.scenes.filter((s) => !titles.has(nameKey(s.title)))
  const relink = (ids: Id[], map: Map<Id, Id>) => ids.map((id) => map.get(id)).filter((id): id is Id => !!id)
  const scenes = fresh.map((s) => ({
    ...s,
    id: newId(),
    done: false,
    checks: s.checks.map((c) => ({ ...c, id: newId() })),
    encounterId: encounters.ids.get(s.encounterId) ?? '',
    npcIds: relink(s.npcIds, npcs.ids),
    lootIds: relink(s.lootIds, loot.ids),
  }))

  return {
    scenes: [...session.scenes, ...scenes],
    encounters: encounters.list,
    npcs: npcs.list,
    loot: loot.list,
    summary: {
      scenesAdded: scenes.length,
      scenesSkipped: pack.scenes.length - scenes.length,
      encountersAdded: encounters.added,
      npcsAdded: npcs.added,
      lootAdded: loot.added,
    },
  }
}

/** Packs the session's scenes with only the encounters, NPCs and loot those scenes use. */
export function toAdventurePack(name: string, session: StoryData): AdventurePack {
  const encounterIds = new Set(session.scenes.map((s) => s.encounterId))
  const npcIds = new Set(session.scenes.flatMap((s) => s.npcIds))
  const lootIds = new Set(session.scenes.flatMap((s) => s.lootIds))
  return {
    app: 'dndmachine-adventure',
    version: 1,
    name,
    scenes: session.scenes.map((s) => ({ ...s, done: false })),
    encounters: session.encounters.filter((e) => encounterIds.has(e.id)),
    npcs: session.npcs.filter((n) => npcIds.has(n.id)),
    loot: session.loot.filter((l) => lootIds.has(l.id)),
  }
}
