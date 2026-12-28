import { findClassPreset } from './classes'
import type { Abilities, AbilityKey, PlayerCharacter, SkillKey, Weapon } from './types'

export const ABILITIES: { key: AbilityKey; label: string; name: string }[] = [
  { key: 'str', label: 'STR', name: 'Strength' },
  { key: 'dex', label: 'DEX', name: 'Dexterity' },
  { key: 'con', label: 'CON', name: 'Constitution' },
  { key: 'int', label: 'INT', name: 'Intelligence' },
  { key: 'wis', label: 'WIS', name: 'Wisdom' },
  { key: 'cha', label: 'CHA', name: 'Charisma' },
]

/** The 18 skills of the 5e rules and the ability each one uses. */
export const SKILLS: { key: SkillKey; name: string; ability: AbilityKey }[] = [
  { key: 'acrobatics', name: 'Acrobatics', ability: 'dex' },
  { key: 'animalHandling', name: 'Animal Handling', ability: 'wis' },
  { key: 'arcana', name: 'Arcana', ability: 'int' },
  { key: 'athletics', name: 'Athletics', ability: 'str' },
  { key: 'deception', name: 'Deception', ability: 'cha' },
  { key: 'history', name: 'History', ability: 'int' },
  { key: 'insight', name: 'Insight', ability: 'wis' },
  { key: 'intimidation', name: 'Intimidation', ability: 'cha' },
  { key: 'investigation', name: 'Investigation', ability: 'int' },
  { key: 'medicine', name: 'Medicine', ability: 'wis' },
  { key: 'nature', name: 'Nature', ability: 'int' },
  { key: 'perception', name: 'Perception', ability: 'wis' },
  { key: 'performance', name: 'Performance', ability: 'cha' },
  { key: 'persuasion', name: 'Persuasion', ability: 'cha' },
  { key: 'religion', name: 'Religion', ability: 'int' },
  { key: 'sleightOfHand', name: 'Sleight of Hand', ability: 'dex' },
  { key: 'stealth', name: 'Stealth', ability: 'dex' },
  { key: 'survival', name: 'Survival', ability: 'wis' },
]

export const DEFAULT_ABILITIES: Abilities = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }

/** Ability modifier: floor((score - 10) / 2). */
export const modifier = (score: number) => Math.floor((score - 10) / 2)

/** Proficiency bonus by character level: +2 at 1-4, rising every four levels. */
export const profBonus = (level: number) => 2 + Math.floor((Math.max(1, level) - 1) / 4)

export const fmtMod = (n: number) => (n >= 0 ? `+${n}` : `${n}`)

/** Each exhaustion level gives -2 to d20 tests (checks, saves and attack rolls). */
export const exhaustionPenalty = (pc: PlayerCharacter) => 2 * pc.exhaustion

/** Saving throw bonus: ability modifier, plus proficiency if proficient, minus exhaustion. */
export const saveBonus = (pc: PlayerCharacter, key: AbilityKey) =>
  modifier(pc.abilities[key]) + (pc.saveProfs.includes(key) ? profBonus(pc.level) : 0) - exhaustionPenalty(pc)

/** Skill bonus before exhaustion: ability modifier, plus proficiency (doubled with expertise). */
const skillBase = (pc: PlayerCharacter, skill: SkillKey) => {
  const def = SKILLS.find((s) => s.key === skill)!
  const proficient = pc.skillProfs.includes(skill)
  const prof = proficient ? profBonus(pc.level) * (pc.expertSkills.includes(skill) ? 2 : 1) : 0
  return modifier(pc.abilities[def.ability]) + prof
}

/** Skill bonus: ability modifier, plus proficiency (doubled with expertise), minus exhaustion. */
export const skillBonus = (pc: PlayerCharacter, skill: SkillKey) => skillBase(pc, skill) - exhaustionPenalty(pc)

/** Every check a DM can call for: plain ability checks, skills and saving throws. */
export type Check = { id: string; label: string } & (
  | { kind: 'ability'; key: AbilityKey }
  | { kind: 'skill'; key: SkillKey }
  | { kind: 'save'; key: AbilityKey }
)

export const CHECKS: Check[] = [
  ...ABILITIES.map((a): Check => ({ id: `ability:${a.key}`, label: `${a.name} check`, kind: 'ability', key: a.key })),
  ...SKILLS.map((s): Check => ({
    id: `skill:${s.key}`,
    label: `${s.name} (${ABILITIES.find((a) => a.key === s.ability)!.label})`,
    kind: 'skill',
    key: s.key,
  })),
  ...ABILITIES.map((a): Check => ({ id: `save:${a.key}`, label: `${a.name} save`, kind: 'save', key: a.key })),
]

/** The bonus a character adds to the d20 for a check, including exhaustion. */
export function checkBonus(pc: PlayerCharacter, check: Check): number {
  if (check.kind === 'skill') return skillBonus(pc, check.key)
  if (check.kind === 'save') return saveBonus(pc, check.key)
  return modifier(pc.abilities[check.key]) - exhaustionPenalty(pc)
}

/** Group check: the group succeeds if at least half of its members succeed. */
export const groupSucceeds = (passed: number, total: number) => total > 0 && passed * 2 >= total

/** Passive Perception: 10 + the Perception bonus. */
export const passivePerception = (pc: PlayerCharacter) => 10 + skillBase(pc, 'perception')

/** Weapon attack bonus: ability modifier, plus proficiency if proficient, minus exhaustion. */
export const attackBonus = (pc: PlayerCharacter, w: Weapon) =>
  modifier(pc.abilities[w.ability]) + (w.proficient ? profBonus(pc.level) : 0) - exhaustionPenalty(pc)

/** XP needed to reach each level; index 0 = level 1. */
export const LEVEL_XP = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000,
  265000, 305000, 355000,
]

/** True when the character has enough XP for the next level. */
export const canLevelUp = (pc: PlayerCharacter) => pc.level < 20 && pc.xp >= LEVEL_XP[pc.level]

/** Hit points gained on level-up using the average die result: half the die + 1 + CON modifier, at least 1. */
export const levelUpHp = (pc: PlayerCharacter) =>
  Math.max(1, Math.floor((findClassPreset(pc.className)?.hitDie ?? 8) / 2) + 1 + modifier(pc.abilities.con))

/** Saving throw proficiencies that a class grants, e.g. "STR, CON" -> ['str', 'con']. */
export function classSaveProfs(className: string): AbilityKey[] {
  const preset = findClassPreset(className)
  if (!preset) return []
  return preset.saves.split(',').map((s) => s.trim().toLowerCase() as AbilityKey)
}

/** Fills in fields that older saved or imported characters don't have. */
export function normalizePc(pc: PlayerCharacter): PlayerCharacter {
  return {
    ...pc,
    abilities: { ...DEFAULT_ABILITIES, ...(pc.abilities ?? {}) },
    spells: Array.isArray(pc.spells) ? pc.spells : [],
    saveProfs: Array.isArray(pc.saveProfs) ? pc.saveProfs : classSaveProfs(pc.className),
    skillProfs: Array.isArray(pc.skillProfs) ? pc.skillProfs : [],
    hitDiceUsed: typeof pc.hitDiceUsed === 'number' ? pc.hitDiceUsed : 0,
    expertSkills: Array.isArray(pc.expertSkills) ? pc.expertSkills : [],
    inspiration: pc.inspiration === true,
    exhaustion: typeof pc.exhaustion === 'number' ? pc.exhaustion : 0,
    xp: typeof pc.xp === 'number' ? pc.xp : 0,
    weapons: Array.isArray(pc.weapons) ? pc.weapons : [],
  }
}
