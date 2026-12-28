export type Id = string

export type CombatantKind = 'pc' | 'monster' | 'npc'

export interface Condition {
  id: Id
  name: string
  /** Rounds remaining, counted down at the end of the affected creature's turn. null = until removed. */
  roundsLeft: number | null
}

export interface DeathSaves {
  successes: number
  failures: number
}

export interface Combatant {
  id: Id
  name: string
  kind: CombatantKind
  initiative: number
  /** Used to roll initiative and to break ties. */
  initBonus: number
  hp: number
  maxHp: number
  tempHp: number
  ac: number
  conditions: Condition[]
  concentrating: boolean
  deathSaves: DeathSaves
  notes: string
  /** Monster scores, attacks and abilities, copied from its encounter. */
  stats?: string
  /** Set when this combatant mirrors a party member. */
  pcId?: Id
  /** Square on the battle grid; unset until placed. */
  pos?: { x: number; y: number }
  /** Walking speed in feet (default 30). */
  speed?: number
  /** Feet moved this turn, and this turn's Dash and Disengage. Reset when the creature's turn starts. */
  moved?: number
  dashed?: boolean
  disengaged?: boolean
  /** Action, bonus action and reaction used; reset when the creature's turn starts. */
  used?: { action?: boolean; bonus?: boolean; reaction?: boolean }
  /** Recharge abilities used, with the d6 roll they need to come back (5 for "recharge 5–6"). */
  spent?: Record<string, number>
  /** Legendary actions spent this round (reset at the start of its turn) and legendary resistances used. */
  legendaryUsed?: number
  legendaryResistUsed?: number
  /** Extra resistances, immunities and vulnerabilities typed by the DM, e.g. "resist fire; immune poison". */
  defenses?: string
  /** Hidden from the player screen (an ambush, an invisible foe). */
  hidden?: boolean
}

/** Painted grid squares, keyed "x,y". */
export type Terrain = Record<string, 'wall' | 'difficult'>

export interface CombatState {
  combatants: Combatant[]
  turnId: Id | null
  round: number
  active: boolean
  terrain?: Terrain
}

export interface SpellSlot {
  max: number
  used: number
}

export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'

export type SkillKey =
  | 'acrobatics'
  | 'animalHandling'
  | 'arcana'
  | 'athletics'
  | 'deception'
  | 'history'
  | 'insight'
  | 'intimidation'
  | 'investigation'
  | 'medicine'
  | 'nature'
  | 'perception'
  | 'performance'
  | 'persuasion'
  | 'religion'
  | 'sleightOfHand'
  | 'stealth'
  | 'survival'

export type Abilities = Record<AbilityKey, number>

export interface Weapon {
  id: Id
  name: string
  /** Ability used for attack and damage: STR for melee, DEX for finesse or ranged. */
  ability: 'str' | 'dex'
  proficient: boolean
  /** Damage dice without the modifier, e.g. "1d8". */
  damage: string
}

export interface Spell {
  id: Id
  name: string
  /** 0 = cantrip, 1-9 = spell level. */
  level: number
  prepared: boolean
}

export interface PlayerCharacter {
  id: Id
  name: string
  player: string
  className: string
  level: number
  ac: number
  hp: number
  maxHp: number
  tempHp: number
  initBonus: number
  abilities: Abilities
  /** Abilities this character is proficient in for saving throws. */
  saveProfs: AbilityKey[]
  skillProfs: SkillKey[]
  /** Skills with expertise: proficiency bonus is doubled. Must also be in skillProfs. */
  expertSkills: SkillKey[]
  inspiration: boolean
  /** 0-6. Each level gives -2 to d20 tests; a long rest removes one level. */
  exhaustion: number
  xp: number
  weapons: Weapon[]
  /** Hit dice spent (one per level); short rests spend them, long rests recover half. */
  hitDiceUsed: number
  /** Index 0 = 1st-level slots … index 8 = 9th-level slots. */
  slots: SpellSlot[]
  spells: Spell[]
  notes: string
}

export interface EncounterMonster {
  id: Id
  name: string
  count: number
  maxHp: number
  ac: number
  initBonus: number
  /** Scores, attacks and abilities; filled in from a monster preset or typed. */
  stats?: string
}

export interface Encounter {
  id: Id
  name: string
  notes: string
  monsters: EncounterMonster[]
}

export interface Npc {
  id: Id
  name: string
  role: string
  notes: string
}

export interface LootItem {
  id: Id
  name: string
  qty: number
  holder: string
}

/** What a scene check rolls: a skill, a saving throw or a plain ability check. */
export type SceneRoll =
  | { kind: 'skill'; skill: SkillKey }
  | { kind: 'save'; ability: AbilityKey }
  | { kind: 'ability'; ability: AbilityKey }

export interface SceneCheck {
  id: Id
  /** What the check is for, e.g. "Spot the rats before they ambush". */
  label: string
  dc: number
  /** null = the DM adjudicates it without a roll button. */
  roll: SceneRoll | null
  /** Damage dice on a failure, e.g. "1d10". Empty when the check deals no damage. */
  damage: string
  note: string
}

/** One step of an adventure: a place or moment the DM runs. */
export interface Scene {
  id: Id
  title: string
  dmNotes: string
  checks: SceneCheck[]
  /** '' when the scene has no fight. */
  encounterId: Id
  npcIds: Id[]
  lootIds: Id[]
  /** Where to find it in the source book, e.g. "p.2-3". */
  pdfRef: string
  done: boolean
}

/** In whole cells. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** A rectangle on a map grid. */
export interface MapItem extends Rect {
  id: Id
  name: string
  /** Left out of the player view. */
  hidden: boolean
  /** The scene that happens here, '' for none. Set on buildings and rooms. */
  sceneId: Id
}

export type PieceKind = 'room' | 'door' | 'stairs' | 'feature'

/** Something placed on a floor inside a building. */
export interface MapPiece extends MapItem {
  kind: PieceKind
  /** Stairs: the matching stairs on the floor they lead to. */
  twin?: Id
  /** Merged rooms and features: the rectangles that make up the shape, measured from x and y. */
  parts?: Rect[]
}

export interface Floor {
  id: Id
  name: string
  pieces: MapPiece[]
}

export interface Building extends MapItem {
  /** Lowest first. */
  floors: Floor[]
}

export interface LogEntry {
  id: Id
  time: number
  text: string
  kind: 'info' | 'alert' | 'note'
}

export interface Timer {
  id: Id
  label: string
  durationSec: number
  /** Seconds left while paused. */
  remainingSec: number
  /** Epoch ms when a running timer hits zero; null while paused. */
  endsAt: number | null
  done: boolean
}

export interface RollEntry {
  id: Id
  time: number
  expr: string
  total: number
  detail: string
}

export const CONDITIONS = [
  'Blinded',
  'Charmed',
  'Deafened',
  'Exhaustion',
  'Frightened',
  'Grappled',
  'Incapacitated',
  'Invisible',
  'Paralyzed',
  'Petrified',
  'Poisoned',
  'Prone',
  'Restrained',
  'Stunned',
  'Unconscious',
]
