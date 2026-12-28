import type { CombatState, Combatant, Id } from './types'

export const newId = (): Id => crypto.randomUUID()

export const emptyCombat: CombatState = { combatants: [], turnId: null, round: 0, active: false }

export function makeCombatant(input: Partial<Combatant> & { name: string }): Combatant {
  const maxHp = input.maxHp ?? input.hp ?? 1
  return {
    id: newId(),
    kind: 'monster',
    initiative: 0,
    initBonus: 0,
    hp: maxHp,
    maxHp,
    tempHp: 0,
    ac: 10,
    conditions: [],
    concentrating: false,
    deathSaves: { successes: 0, failures: 0 },
    notes: '',
    ...input,
  }
}

/** Highest initiative first; ties go to the higher bonus, then alphabetically. */
export function sortCombatants(list: Combatant[]): Combatant[] {
  return [...list].sort(
    (a, b) =>
      b.initiative - a.initiative || b.initBonus - a.initBonus || a.name.localeCompare(b.name),
  )
}

/** Monsters and NPCs at 0 HP are out of the fight. PCs at 0 HP still take turns (death saves). */
export function isDefeated(c: Combatant): boolean {
  return c.kind !== 'pc' && c.hp <= 0
}

function findNext(
  order: Combatant[],
  idx: number,
  excludeId?: Id,
): { id: Id | null; wrapped: boolean } {
  const n = order.length
  let fallback: { id: Id; wrapped: boolean } | null = null
  for (let step = 1; step <= n; step++) {
    const pos = idx + step
    const c = order[pos % n]
    if (c.id === excludeId) continue
    const found = { id: c.id, wrapped: pos >= n }
    if (!isDefeated(c)) return found
    fallback ??= found
  }
  return fallback ?? { id: null, wrapped: false }
}

/** Start of a creature's turn: movement, actions, its reaction and legendary actions come back. */
export const startTurn = (c: Combatant): Combatant => ({ ...c, moved: 0, dashed: false, disengaged: false, used: {}, legendaryUsed: 0 })

/** Rolls a d6 for each spent recharge ability; a high enough roll makes it usable again. */
export function rollRecharges(c: Combatant, rng: () => number = Math.random): { c: Combatant; rolls: { name: string; roll: number; back: boolean }[] } {
  const spent = Object.entries(c.spent ?? {})
  if (spent.length === 0) return { c, rolls: [] }
  const rolls = spent.map(([name, need]) => {
    const roll = Math.floor(rng() * 6) + 1
    return { name, roll, back: roll >= need }
  })
  return { c: { ...c, spent: Object.fromEntries(spent.filter((_, i) => !rolls[i].back)) }, rolls }
}

export function startCombat(s: CombatState): CombatState {
  if (s.combatants.length === 0) return s
  const order = sortCombatants(s.combatants)
  const combatants = s.combatants.map(startTurn)
  return { ...s, combatants, active: true, round: 1, turnId: findNext(order, -1).id }
}

export function endCombat(s: CombatState): CombatState {
  return { ...s, active: false, round: 0, turnId: null }
}

function tickConditions(c: Combatant): Combatant {
  if (c.conditions.every((k) => k.roundsLeft === null)) return c
  return {
    ...c,
    conditions: c.conditions
      .map((k) => (k.roundsLeft === null ? k : { ...k, roundsLeft: k.roundsLeft - 1 }))
      .filter((k) => k.roundsLeft === null || k.roundsLeft > 0),
  }
}

/** Ends the current turn (ticking that creature's timed conditions) and moves to the next creature. */
export function nextTurn(s: CombatState): CombatState {
  if (!s.active || s.combatants.length === 0) return s
  const combatants = s.combatants.map((c) => (c.id === s.turnId ? tickConditions(c) : c))
  const order = sortCombatants(combatants)
  const idx = order.findIndex((c) => c.id === s.turnId)
  const next = findNext(order, idx)
  return {
    ...s,
    combatants: combatants.map((c) => (c.id === next.id ? startTurn(c) : c)),
    turnId: next.id,
    round: s.round + (next.wrapped ? 1 : 0),
  }
}

export function removeCombatant(s: CombatState, id: Id): CombatState {
  const combatants = s.combatants.filter((c) => c.id !== id)
  if (combatants.length === s.combatants.length) return s
  if (s.turnId !== id) return { ...s, combatants }
  const order = sortCombatants(s.combatants)
  const next = findNext(order, order.findIndex((c) => c.id === id), id)
  if (next.id === null) return { ...emptyCombat }
  return { ...s, combatants, turnId: next.id, round: s.round + (next.wrapped ? 1 : 0) }
}

export function mapCombatant(
  s: CombatState,
  id: Id,
  fn: (c: Combatant) => Combatant,
): CombatState {
  return { ...s, combatants: s.combatants.map((c) => (c.id === id ? fn(c) : c)) }
}

/** Temp HP soaks damage first. Dropping to 0 HP ends concentration. */
export function applyDamage(c: Combatant, amount: number): Combatant {
  const dmg = Math.max(0, Math.floor(amount))
  if (dmg === 0) return c
  const absorbed = Math.min(c.tempHp, dmg)
  const hp = Math.max(0, c.hp - (dmg - absorbed))
  return {
    ...c,
    tempHp: c.tempHp - absorbed,
    hp,
    concentrating: hp > 0 && c.concentrating,
  }
}

export function applyHeal(c: Combatant, amount: number): Combatant {
  const heal = Math.max(0, Math.floor(amount))
  if (heal === 0) return c
  return {
    ...c,
    hp: Math.min(c.maxHp, c.hp + heal),
    deathSaves: { successes: 0, failures: 0 },
  }
}

/** Temp HP doesn't stack: the larger value wins. */
export function applyTempHp(c: Combatant, amount: number): Combatant {
  return { ...c, tempHp: Math.max(c.tempHp, Math.max(0, Math.floor(amount))) }
}

export function concentrationDc(damage: number): number {
  return Math.max(10, Math.floor(damage / 2))
}
