import { ABILITIES, SKILLS, exhaustionPenalty, modifier, saveBonus, skillBonus } from './characters'
import { newId } from './combat'
import { rollDie, type Rng } from './dice'
import type { Id, PlayerCharacter, Scene, SceneCheck, SceneRoll } from './types'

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
