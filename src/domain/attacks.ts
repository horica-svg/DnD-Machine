/**
 * Reads a creature's numbers out of its stats text (as written by monster presets, or typed by
 * the DM in the same shape) and resolves attack rolls and saving throws.
 */
import { ABILITIES, modifier } from './characters'
import type { Abilities, AbilityKey } from './types'

export interface StatAttack {
  name: string
  bonus: number
  damage: string
  /** Damage type of the main damage, guessed from the weapon name when the text has none. */
  type?: string
  /** Extra damage on a hit, e.g. "2d6 fire". */
  extra?: string
}

export interface StatSave {
  name: string
  dc: number
  ability: AbilityKey
  damage?: string
  type?: string
  half: boolean
  /** d6 roll needed to recharge (5 for "recharge 5–6"), when the ability recharges. */
  recharge?: number
  /** Area such as "60-ft. cone", for aiming on the grid. */
  area?: string
}

export interface ParsedStats {
  scores: Abilities | null
  attacks: StatAttack[]
  saves: StatSave[]
  /** Spell save DC and spell attack bonus, when the text has a "Spellcasting" line. */
  casting: { dc: number; attack: number } | null
  spells: string[]
  /** Legendary actions per round and legendary resistances per day (0 when it has none). */
  legendary: number
  legendaryResist: number
  lair: boolean
  /** Sentences that describe a bonus action, e.g. "Disengage or Hide as a bonus action". */
  bonusActions: string[]
  /** Sentences that describe a reaction, e.g. "Parry: +2 AC against one hit (reaction)". */
  reactions: string[]
  /** Class level from a "Class: Ranger 3" line, for cantrip damage. */
  level: number | null
  speed: number | null
}

 export const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
]

const WEAPON_TYPES: [RegExp, string][] = [
  [/sword|scimitar|axe|claw|scythe|halberd|glaive|talon|wings?\b/i, 'slashing'],
  [/bow|dagger|spear|javelin|bite|beak|horn|gore|sting|spike|pike|rapier|trident|dart|morningstar|tusk|drain|pick/i, 'piercing'],
  [/club|mace|hammer|slam|fist|rock|staff|flail|tail|sling|pseudopod|maul|whip/i, 'bludgeoning'],
]

/** Damage type for a weapon or natural attack, guessed from its name. */
export const weaponDamageType = (name: string) => WEAPON_TYPES.find(([re]) => re.test(name))?.[1]

export interface Defenses {
  immune: string[]
  resist: string[]
  vulnerable: string[]
}

/**
 * Reads resistances, immunities and vulnerabilities from sentences such as "Immune to poison and psychic damage",
 * "Half damage from bludgeoning, piercing and slashing", "Double damage from fire" or "resist cold".
 * shortcut: "nonmagical weapons" counts as bludgeoning, piercing and slashing; magic weapons are not tracked.
 */
export function parseDefenses(...texts: (string | undefined)[]): Defenses {
  const out: Defenses = { immune: [], resist: [], vulnerable: [] }
  for (const clause of texts.join('. ').split(/[.;\n]/)) {
    const kind = /immun/i.test(clause) ? 'immune' : /resist|half damage/i.test(clause) ? 'resist' : /vulnerab|double damage/i.test(clause) ? 'vulnerable' : null
    if (!kind) continue
    const lower = clause.toLowerCase()
    const types = DAMAGE_TYPES.filter((t) => lower.includes(t))
    if (/nonmagical weapons/.test(lower)) types.push('bludgeoning', 'piercing', 'slashing')
    out[kind].push(...types.filter((t) => !out[kind].includes(t)))
  }
  return out
}

/** Damage after immunity (none), resistance (half, rounded down) and vulnerability (double). */
export function adjustDamage(n: number, type: string | undefined, d: Defenses): { damage: number; note: string } {
  const t = type?.toLowerCase()
  if (!t) return { damage: n, note: '' }
  if (d.immune.includes(t)) return { damage: 0, note: ` (immune to ${t})` }
  if (d.resist.includes(t)) return { damage: Math.floor(n / 2), note: ` (resists ${t})` }
  if (d.vulnerable.includes(t)) return { damage: n * 2, note: ` (vulnerable to ${t})` }
  return { damage: n, note: '' }
}

const DICE = String.raw`\d+d\d+(?:[+-]\d+)?`
const ATTACK = new RegExp(String.raw`([A-Za-z][A-Za-z' ]*?)\s\+(\d+),\s\d+\s\((${DICE})\)(?:\s+plus\s+\d+\s+\((${DICE})\)\s+(\w+))?`, 'g')
const SAVE = new RegExp(String.raw`DC (\d+) (STR|DEX|CON|INT|WIS|CHA)([^.;]*)`, 'g')
const FILLER = /^(?:(?:and|or|then|two|three|plus)\s+)+/i

const line = (text: string, label: string) => new RegExp(String.raw`^${label}:\s*(.*)$`, 'm').exec(text)?.[1] ?? ''

const sentences = (text: string) => text.split(/\.\s|\n/).map((x) => x.replace(/^(?:Attacks|Special):\s*/, '').replace(/\.$/, '').trim())

export function parseStats(text = ''): ParsedStats {
  const scoreMatches = [...(text.split('\n')[0] ?? '').matchAll(/\b(STR|DEX|CON|INT|WIS|CHA) (\d+)\b/g)]
  const scores =
    scoreMatches.length === 6
      ? (Object.fromEntries(scoreMatches.map(([, k, v]) => [k.toLowerCase(), Number(v)])) as Abilities)
      : null

  const attacks = [...line(text, 'Attacks').matchAll(ATTACK)].map(([whole, name, bonus, damage, extra, type]) => {
    const clean = name.replace(FILLER, '').trim().replace(/^\w/, (c) => c.toUpperCase())
    // "withering touch +5, 17 (4d6+3) necrotic": a type word right after the dice.
    const after = new RegExp(String.raw`^\s+(${DAMAGE_TYPES.join('|')})\b`).exec(text.slice(text.indexOf(whole) + whole.length))?.[1]
    const typeOf = extra ? undefined : after
    return {
      name: clean,
      bonus: Number(bonus),
      damage,
      ...((typeOf ?? weaponDamageType(clean)) && { type: typeOf ?? weaponDamageType(clean) }),
      ...(extra && { extra: `${extra} ${type}` }),
    }
  })

  // A save's name is the start of its sentence ("Fire breath (recharge 5–6), 60-ft. cone: DC 21 DEX").
  const saves = [...text.matchAll(SAVE)].map((m) => {
    const before = text.slice(0, m.index).split(/\.\s(?=[A-Z])|\n|;\s/).at(-1) ?? ''
    const name = before.replace(/^(?:Attacks|Special):\s*/, '').split(/[:(,]/)[0].trim() || 'Save'
    const sentence = `${before} ${m[3]}`.toLowerCase()
    const recharge = /recharge (\d)/.exec(before)
    const area = /(\d+)-ft\. (cone|line|cube|sphere|cylinder)/.exec(before)
    return {
      name,
      dc: Number(m[1]),
      ability: m[2].toLowerCase() as AbilityKey,
      damage: new RegExp(String.raw`\((${DICE})\)`).exec(m[3])?.[1],
      type: DAMAGE_TYPES.find((t) => sentence.includes(t)),
      half: /half/.test(m[3]),
      ...(recharge && { recharge: Number(recharge[1]) }),
      ...(area && { area: `${area[1]}-ft. ${area[2]}` }),
    }
  })

  const cast = /Spellcasting[^:\n]*:\s*DC (\d+), \+(\d+) to hit/.exec(text)
  const spells = line(text, 'Spells')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const speed = /\bSpeed (\d+) ft/i.exec(text)
  const level = /^Class: \w+ (\d+)/m.exec(text)
  return {
    scores,
    attacks,
    saves,
    casting: cast ? { dc: Number(cast[1]), attack: Number(cast[2]) } : null,
    spells,
    legendary: Number(/(\d+) legendary actions/i.exec(text)?.[1] ?? 0),
    legendaryResist: Number(/legendary resistance (\d+)\/day/i.exec(text)?.[1] ?? 0),
    lair: /\blair actions?\b/i.test(text),
    bonusActions: sentences(text).filter((x) => /bonus action/i.test(x)),
    reactions: sentences(text).filter((x) => /\breaction\b/i.test(x)),
    level: level ? Number(level[1]) : null,
    speed: speed ? Number(speed[1]) : null,
  }
}

/** A monster's saving throw bonus: the ability modifier (proficient saves are not listed in the presets). */
export const statSaveBonus = (scores: Abilities | null, key: AbilityKey) => (scores ? modifier(scores[key]) : 0)

export const abilityLabel = (key: AbilityKey) => ABILITIES.find((a) => a.key === key)!.label

export type AttackOutcome = 'crit' | 'hit' | 'miss'

/** A natural 20 always hits (critical), a natural 1 always misses, otherwise total vs AC. */
export function attackOutcome(natural: number, total: number, ac: number): AttackOutcome {
  if (natural === 20) return 'crit'
  if (natural === 1) return 'miss'
  return total >= ac ? 'hit' : 'miss'
}

/** Critical hits roll the damage dice twice: "2d6+3" becomes "4d6+3". */
export const critDice = (expr: string) => expr.replace(/(\d*)d(\d+)/g, (_, n, s) => `${2 * (Number(n) || 1)}d${s}`)

/** Damage taken after a save: half or nothing on a success, as the effect says. */
export const saveDamage = (damage: number, saved: boolean, half: boolean) => (saved ? (half ? Math.floor(damage / 2) : 0) : damage)
