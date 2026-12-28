/** Dice rolls that touch the store: checks, attacks, saves and spells, all written to the session log. */
import { abilityLabel, adjustDamage, attackOutcome, critDice, parseDefenses, parseStats, saveDamage, statSaveBonus } from '../domain/attacks'
import { fmtMod, saveBonus } from '../domain/characters'
import { hitsOnCast, spellDamage, spellHealing, type SrdSpell } from '../domain/spells'
import type { AbilityKey, Combatant, Id, PlayerCharacter } from '../domain/types'
import { useStore } from '../store'

export type RollMode = 'normal' | 'adv' | 'dis'

export const MODE_DICE: Record<RollMode, string> = { normal: '1d20', adv: '2d20kh1', dis: '2d20kl1' }
export const MODE_NOTE: Record<RollMode, string> = { normal: '', adv: ' with advantage', dis: ' with disadvantage' }

/** Rolls through the dice roller (so it shows in the sidebar) and returns the result, or null on a bad expression. */
function rollExpr(expr: string) {
  const act = useStore.getState()
  const error = act.rollDice(expr)
  if (error) {
    act.addLog(`${expr}: ${error}`, 'alert')
    return null
  }
  return useStore.getState().rolls[0]
}

/** Cover adds to AC and to DEX saves: +2 half cover, +5 three-quarters cover. */
export type Cover = 0 | 2 | 5

type Turn = 'action' | 'bonus' | 'reaction'

/** Marks an action, bonus action or reaction as used this turn (a reminder; nothing is blocked). */
export function markUsed(id: Id, kind: Turn) {
  const c = live(id)
  if (c) useStore.getState().updateCombatant(id, { used: { ...c.used, [kind]: true } })
}

/** The action type a spell's casting time takes. */
export const castingTurn = (time: string): Turn => (/bonus/i.test(time) ? 'bonus' : /reaction/i.test(time) ? 'reaction' : 'action')

/** Applies typed damage parts to a target after its resistances, immunities and vulnerabilities. */
function hurt(t: Combatant, parts: { n: number; type?: string }[]) {
  const d = parseDefenses(t.kind === 'pc' ? '' : t.stats, t.defenses)
  const adjusted = parts.map((p) => adjustDamage(p.n, p.type, d))
  const total = adjusted.reduce((sum, p) => sum + p.damage, 0)
  if (total > 0) useStore.getState().damage(t.id, total)
  return { total, note: adjusted.map((p) => p.note).join('') }
}

const live = (id: Id) => useStore.getState().combat.combatants.find((c) => c.id === id)
const pcOf = (c: Combatant) => (c.pcId ? useStore.getState().party.find((p) => p.id === c.pcId) : undefined)

/** A creature's saving throw bonus: the character sheet for PCs, ability scores from the stats text otherwise. */
export function combatantSaveBonus(c: Combatant, ability: AbilityKey): number {
  const pc = pcOf(c)
  return pc ? saveBonus(pc, ability) : statSaveBonus(parseStats(c.stats).scores, ability)
}

export interface AttackSpec {
  name: string
  bonus: number
  /** Damage dice with the modifier, e.g. "1d8+3"; null for attacks without damage. */
  damage: string | null
  type?: string
  /** Extra damage dice on a hit, e.g. "2d6 fire". */
  extra?: string
}

/** One attack roll against each target's AC; hits roll damage (doubled dice on a crit) and apply it. */
export function attackTargets(attacker: Combatant, targetIds: Id[], a: AttackSpec, mode: RollMode, cover: Cover = 0) {
  for (const id of targetIds) {
    const t = live(id)
    const r = rollExpr(`${MODE_DICE[mode]}${fmtMod(a.bonus)}`)
    if (!t || !r) continue
    const ac = t.ac + cover
    const outcome = attackOutcome(r.total - a.bonus, r.total, ac)
    const head = `${attacker.name} → ${t.name}: ${a.name}${MODE_NOTE[mode]} ${r.total} vs AC ${ac}${cover ? ` (cover +${cover})` : ''}`
    const act = useStore.getState()
    if (outcome === 'miss' || !a.damage) {
      act.addLog(`${head}: ${outcome === 'miss' ? 'miss, no damage' : outcome === 'crit' ? 'critical hit' : 'hit'}`)
      continue
    }
    const dice = (d: string) => (outcome === 'crit' ? critDice(d) : d)
    const main = rollExpr(dice(a.damage))
    const [extraDice, extraType] = a.extra?.split(' ') ?? []
    const extra = extraDice ? rollExpr(dice(extraDice)) : null
    if (!main) continue
    const parts = [{ n: Math.max(0, main.total), type: a.type }, ...(extra ? [{ n: Math.max(0, extra.total), type: extraType }] : [])]
    const done = hurt(t, parts)
    const rolled = [main, extra].filter(Boolean).map((x) => x!.detail).join(' + ')
    act.addLog(`${head}: ${outcome === 'crit' ? 'CRITICAL HIT' : 'hit'}, ${done.total} damage (${rolled})${done.note}`, outcome === 'crit' ? 'alert' : 'info')
  }
}

export interface SaveSpec {
  name: string
  dc: number
  ability: AbilityKey
  damage?: string | null
  type?: string
  half: boolean
  recharge?: number
}

/** One damage roll for the effect, then each target saves; failures take it all, successes half or none. */
export function saveTargets(source: Combatant, targetIds: Id[], e: SaveSpec, mode: RollMode, cover: Cover = 0) {
  if (e.recharge) {
    const src = live(source.id)
    useStore.getState().updateCombatant(source.id, { spent: { ...src?.spent, [e.name]: e.recharge } })
  }
  const dmg = e.damage ? rollExpr(e.damage) : null
  for (const id of targetIds) {
    const t = live(id)
    if (!t) continue
    const bonus = combatantSaveBonus(t, e.ability) + (e.ability === 'dex' ? cover : 0)
    const r = rollExpr(`${MODE_DICE[mode]}${fmtMod(bonus)}`)
    if (!r) continue
    const saved = r.total >= e.dc
    const head = `${source.name} → ${t.name}: ${e.name}, ${abilityLabel(e.ability)} save${MODE_NOTE[mode]} ${r.total} vs DC ${e.dc}: ${saved ? 'saved' : 'failed'}`
    const act = useStore.getState()
    if (!dmg) {
      act.addLog(head)
      continue
    }
    const done = hurt(t, [{ n: saveDamage(Math.max(0, dmg.total), saved, e.half), type: e.type }])
    act.addLog(`${head}, ${done.total} damage${saved && e.half ? ' (half)' : ''}${done.note}`)
  }
}

/** A creature's own saving throw, against an optional DC. */
export function rollOwnSave(c: Combatant, ability: AbilityKey, mode: RollMode, dc: number | null) {
  const bonus = combatantSaveBonus(c, ability)
  const r = rollExpr(`${MODE_DICE[mode]}${fmtMod(bonus)}`)
  if (!r) return
  const outcome = dc === null ? '' : ` vs DC ${dc}: ${r.total >= dc ? 'success' : 'failure'}`
  useStore.getState().addLog(`${c.name}: ${abilityLabel(ability)} save${MODE_NOTE[mode]} ${r.total} (${r.detail})${outcome}`)
}

export interface Caster {
  dc: number
  attack: number
  mod: number
  /** Character level, for cantrip damage. */
  level: number
}

/**
 * Casts an SRD spell: spends the slot (for PCs), then resolves it as a spell attack, a saving throw,
 * healing, or automatic damage, depending on the spell.
 * shortcut: Magic Missile and similar auto-hit spells deal their full roll to each target instead of splitting darts.
 */
export function castSpell(caster: Combatant, spell: SrdSpell, slotLevel: number, targetIds: Id[], mode: RollMode, k: Caster, pc?: PlayerCharacter, cover: Cover = 0) {
  const act = useStore.getState()
  if (pc && spell.level > 0) {
    const slot = pc.slots[slotLevel - 1]
    if (!slot || slot.used >= slot.max) return act.addLog(`${caster.name} has no ${slotLevel}-level slot left for ${spell.name}`, 'alert')
    act.updatePc(pc.id, { slots: pc.slots.map((s, i) => (i === slotLevel - 1 ? { ...s, used: s.used + 1 } : s)) })
  }
  if (spell.conc) act.updateCombatant(caster.id, { concentrating: true })
  markUsed(caster.id, castingTurn(spell.time))
  const upcast = spell.level > 0 && slotLevel > spell.level ? ` with a level ${slotLevel} slot` : ''
  act.addLog(`${caster.name} casts ${spell.name}${upcast}${spell.conc ? ' (concentration)' : ''}`)

  const damage = spellDamage(spell, k.level, slotLevel, k.mod)
  const heal = spellHealing(spell, slotLevel, k.mod)
  const type = spell.damage?.type.toLowerCase()
  if (spell.attack) return attackTargets(caster, targetIds, { name: spell.name, bonus: k.attack, damage, type }, mode, cover)
  if (spell.save) return saveTargets(caster, targetIds, { name: spell.name, dc: k.dc, ability: spell.save, damage, type, half: spell.onSave === 'half' }, mode, cover)
  if (heal) {
    for (const id of targetIds) {
      const r = rollExpr(heal)
      if (r) act.heal(id, Math.max(0, r.total))
    }
    return
  }
  if (damage && !hitsOnCast(spell)) return act.addLog(`${spell.name}: its ${damage}${type ? ` ${type}` : ''} damage applies later (see the spell), so it was not rolled`)
  if (damage) {
    for (const id of targetIds) {
      const r = rollExpr(damage)
      const t = live(id)
      if (!r || !t) continue
      const done = hurt(t, [{ n: Math.max(0, r.total), type }])
      act.addLog(`${spell.name} hits ${t.name} for ${done.total} (${r.detail})${done.note}`)
    }
  }
}
