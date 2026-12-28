/**
 * Spells and spell slots from the System Reference Document 5.1 by Wizards of the Coast LLC,
 * licensed under CC-BY-4.0 (attribution in README.md). Data via the 5e-bits/5e-database project (MIT).
 * Each spell keeps its rules numbers and the first sentence of its description, not the full text.
 */
import data from './srd-spells.json'
import { findClassPreset } from './classes'
import { exhaustionPenalty, modifier, profBonus } from './characters'
import type { AbilityKey, PlayerCharacter, SpellSlot } from './types'

export interface SrdSpell {
  name: string
  level: number
  school: string
  classes: string[]
  time: string
  range: string
  duration: string
  conc?: boolean
  ritual?: boolean
  attack?: 'melee' | 'ranged'
  save?: AbilityKey
  /** What a successful save does: half damage or no effect. */
  onSave?: string
  /** Damage dice by slot level ("slot") or by character level ("char", cantrips). */
  damage?: { type: string; scale: 'slot' | 'char'; dice: Record<string, string> }
  /** Healing dice by slot level; MOD means the spellcasting modifier. */
  heal?: Record<string, string>
  area?: string
  summary: string
}

interface ClassTable {
  /** Index 0 = character level 1; each row is slots for spell levels 1-9. */
  slots: number[][]
  cantrips: number[]
  /** Spells known by level, or null for classes that prepare spells each day. */
  known: (number | null)[] | null
}

// The source data misses the attack roll or save on a few damage spells.
const FIXES: Record<string, Partial<SrdSpell>> = {
  'Scorching Ray': { attack: 'ranged' },
  'Flame Blade': { attack: 'melee' },
  'Flaming Sphere': { save: 'dex', onSave: 'half' },
  'Call Lightning': { save: 'dex', onSave: 'half' },
}
export const SPELLS = (data.spells as SrdSpell[]).map((s) => (FIXES[s.name] ? { ...s, ...FIXES[s.name] } : s))

/**
 * Damage spells with no attack roll or save that hit as soon as they are cast. Others in that
 * group (Divine Favor, Branding Smite, Sleep…) deal their damage later or another way, so are not rolled.
 */
export const hitsOnCast = (s: SrdSpell) => s.name === 'Magic Missile'
const TABLES = data.classes as Record<string, ClassTable>

const byName = new Map(SPELLS.map((s) => [s.name.toLowerCase(), s]))
export const findSpell = (name: string) => byName.get(name.trim().toLowerCase())

const table = (className: string) => {
  const preset = findClassPreset(className)
  return preset ? TABLES[preset.name] : undefined
}
const row = (level: number) => Math.min(20, Math.max(1, level)) - 1

/** Spell slot maximums for a class and level, or null for non-casters and unknown classes. */
export function classSlots(className: string, level: number): number[] | null {
  const t = table(className)
  return t ? t.slots[row(level)] : null
}

/** New slot list after a level change: maximums from the class table, used slots kept. */
export function slotsForLevel(className: string, level: number, current: SpellSlot[]): SpellSlot[] {
  const max = classSlots(className, level)
  if (!max) return current
  return max.map((m, i) => ({ max: m, used: Math.min(current[i]?.used ?? 0, m) }))
}

/** Highest spell level the class can cast at this level (0 = cantrips only or none). */
export function maxSpellLevel(className: string, level: number): number {
  const max = classSlots(className, level)
  return max ? max.reduce((hi, n, i) => (n > 0 ? i + 1 : hi), 0) : 0
}

/** How many cantrips and spells the class knows, or how many it can prepare. */
export interface SpellAllowance {
  cantrips: number
  /** Spells known, or spells that can be prepared each day. */
  spells: number
  prepared: boolean
  /** Most levelled spells the character can have on their list: known spells, a wizard's spellbook, or the prepared count. */
  limit: number
  /** How the list is described: "knows", "spellbook" or "prepares". */
  label: 'knows' | 'spellbook' | 'prepares'
}

export function spellAllowance(pc: PlayerCharacter): SpellAllowance | null {
  const t = table(pc.className)
  const preset = findClassPreset(pc.className)
  if (!t || !preset?.spellAbility) return null
  const cantrips = t.cantrips[row(pc.level)]
  const known = t.known?.[row(pc.level)]
  if (known != null) return { cantrips, spells: known, prepared: false, limit: known, label: 'knows' }
  // Prepared casters: level + modifier (paladins: half level + modifier), at least one.
  const lvl = preset.name === 'Paladin' ? Math.floor(pc.level / 2) : pc.level
  const spells = maxSpellLevel(pc.className, pc.level) === 0 ? 0 : Math.max(1, lvl + modifier(pc.abilities[preset.spellAbility]))
  // A wizard's spellbook starts with six spells and gains two each level.
  if (preset.name === 'Wizard') return { cantrips, spells, prepared: true, limit: 6 + 2 * (Math.max(1, pc.level) - 1), label: 'spellbook' }
  return { cantrips, spells, prepared: true, limit: spells, label: 'prepares' }
}

/** Whether one more spell of this level fits the character's limits (always true for classes without a table). */
export function canAddSpell(pc: PlayerCharacter, level: number): boolean {
  const a = spellAllowance(pc)
  if (!a) return true
  const have = pc.spells.filter((s) => (level === 0 ? s.level === 0 : s.level > 0)).length
  return have < (level === 0 ? a.cantrips : a.limit)
}

/** SRD spells on the class list that this character can cast now. */
export function availableSpells(className: string, level: number): SrdSpell[] {
  const preset = findClassPreset(className)
  if (!preset) return []
  const top = maxSpellLevel(className, level)
  const hasCantrips = (table(className)?.cantrips[row(level)] ?? 0) > 0
  return SPELLS.filter((s) => s.classes.includes(preset.name) && (s.level === 0 ? hasCantrips : s.level <= top))
}

/** Spell save DC and spell attack bonus, from the class's spellcasting ability. */
export function spellcasting(pc: PlayerCharacter): { dc: number; attack: number; mod: number } | null {
  const ability = findClassPreset(pc.className)?.spellAbility
  if (!ability) return null
  const mod = modifier(pc.abilities[ability])
  const prof = profBonus(pc.level)
  return { dc: 8 + prof + mod, attack: prof + mod - exhaustionPenalty(pc), mod }
}

/** Picks the dice for the highest listed level at or below `level`. */
const atLevel = (dice: Record<string, string>, level: number) => {
  const keys = Object.keys(dice).map(Number).sort((a, b) => a - b)
  const key = keys.filter((k) => k <= level).at(-1) ?? keys[0]
  return dice[String(key)]
}

/**
 * Damage dice for a cast: cantrips grow with character level (5th, 11th, 17th),
 * levelled spells grow with the slot they are cast with.
 */
export function spellDamage(spell: SrdSpell, characterLevel: number, slotLevel = spell.level, mod = 0): string | null {
  if (!spell.damage) return null
  // Flame Strike lists its two damage types as "4d6OR5d6": both are dealt.
  return withMod(atLevel(spell.damage.dice, spell.damage.scale === 'char' ? characterLevel : slotLevel).replace('OR', '+'), mod)
}

const withMod = (expr: string, mod: number) => expr.replace(/\+?MOD/, mod === 0 ? '' : mod > 0 ? `+${mod}` : `${mod}`)

/** Healing dice for a cast, with MOD replaced by the caster's modifier. */
export function spellHealing(spell: SrdSpell, slotLevel: number, mod: number): string | null {
  if (!spell.heal) return null
  return withMod(atLevel(spell.heal, slotLevel), mod)
}

/** The range in feet, or null for touch, self and other non-numeric ranges. */
export function rangeFeet(range: string): number | null {
  const m = /^(\d+) feet/.exec(range)
  if (m) return Number(m[1])
  if (range === 'Touch') return 5
  return null
}

/** Short rest: warlocks get their pact magic slots back; other casters keep theirs used. */
export const shortRestSlots = (pc: PlayerCharacter): SpellSlot[] =>
  findClassPreset(pc.className)?.name === 'Warlock' ? pc.slots.map((s) => ({ ...s, used: 0 })) : pc.slots
