/**
 * Class presets from the 5e Basic Rules (the twelve classes in the free rules).
 * Level 1 values only: hit die, saving throws, primary abilities, armour
 * proficiency and 1st-level spell slots (Warlock uses pact magic: 1 slot).
 */
import type { AbilityKey } from './types'

export interface ClassPreset {
  name: string
  hitDie: number
  saves: string
  primary: string
  armor: string
  /** Number of 1st-level spell slots at character level 1. */
  slots1: number
  /** Ability used for spell save DC and spell attacks; null for non-casters. */
  spellAbility: AbilityKey | null
}

export const CLASS_PRESETS: ClassPreset[] = [
  { name: 'Barbarian', hitDie: 12, saves: 'STR, CON', primary: 'STR', armor: 'Light, medium, shields', slots1: 0, spellAbility: null },
  { name: 'Bard', hitDie: 8, saves: 'DEX, CHA', primary: 'CHA', armor: 'Light', slots1: 2, spellAbility: 'cha' },
  { name: 'Cleric', hitDie: 8, saves: 'WIS, CHA', primary: 'WIS', armor: 'Light, medium, shields', slots1: 2, spellAbility: 'wis' },
  { name: 'Druid', hitDie: 8, saves: 'INT, WIS', primary: 'WIS', armor: 'Light, medium (non-metal), shields', slots1: 2, spellAbility: 'wis' },
  { name: 'Fighter', hitDie: 10, saves: 'STR, CON', primary: 'STR or DEX', armor: 'All armour, shields', slots1: 0, spellAbility: null },
  { name: 'Monk', hitDie: 8, saves: 'STR, DEX', primary: 'DEX and WIS', armor: 'None', slots1: 0, spellAbility: null },
  { name: 'Paladin', hitDie: 10, saves: 'WIS, CHA', primary: 'STR and CHA', armor: 'All armour, shields', slots1: 0, spellAbility: 'cha' },
  { name: 'Ranger', hitDie: 10, saves: 'STR, DEX', primary: 'DEX and WIS', armor: 'Light, medium, shields', slots1: 0, spellAbility: 'wis' },
  { name: 'Rogue', hitDie: 8, saves: 'DEX, INT', primary: 'DEX', armor: 'Light', slots1: 0, spellAbility: null },
  { name: 'Sorcerer', hitDie: 6, saves: 'CON, CHA', primary: 'CHA', armor: 'None', slots1: 2, spellAbility: 'cha' },
  { name: 'Warlock', hitDie: 8, saves: 'WIS, CHA', primary: 'CHA', armor: 'Light', slots1: 1, spellAbility: 'cha' },
  { name: 'Wizard', hitDie: 6, saves: 'INT, WIS', primary: 'INT', armor: 'None', slots1: 2, spellAbility: 'int' },
]

export const findClassPreset = (name: string) =>
  CLASS_PRESETS.find((c) => c.name.toLowerCase() === name.trim().toLowerCase())
