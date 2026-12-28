import { useState } from 'react'
import { abilityLabel, parseDefenses, parseStats, weaponDamageType, type StatAttack } from '../domain/attacks'
import { ABILITIES, attackBonus, fmtMod, modifier, passivePerception, profBonus } from '../domain/characters'
import { isDefeated } from '../domain/combat'
import { distanceFt, movementLeft, parseArea, speedOf, type AreaShape } from '../domain/grid'
import { findSpell, rangeFeet, spellDamage, spellHealing, spellcasting, type SrdSpell } from '../domain/spells'
import type { Combatant, Id, PlayerCharacter } from '../domain/types'
import { useStore } from '../store'
import {
  attackTargets,
  castSpell,
  castingTurn,
  combatantSaveBonus,
  markUsed,
  rollOwnSave,
  saveTargets,
  type Caster,
  type Cover,
  type RollMode,
} from './combatRolls'
import { NumField, TextField } from './fields'

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th']
const hostile = (a: Combatant, b: Combatant) => (a.kind === 'pc') !== (b.kind === 'pc')

/** An area to place on the grid; the grid picks everyone inside it as targets. */
export interface AimRequest {
  casterId: Id
  label: string
  shape: AreaShape
  size: number
}

/** Everything the selected creature can do on its turn: move, attack, cast, and its own saves. */
export function CombatActions({
  c,
  all,
  picked,
  setPicked,
  onAim,
}: {
  c: Combatant
  all: Combatant[]
  picked: Id[]
  setPicked: (ids: Id[]) => void
  onAim: (a: AimRequest) => void
}) {
  const pc = useStore((s) => (c.pcId ? s.party.find((p) => p.id === c.pcId) : undefined))
  const act = useStore.getState()
  const [mode, setMode] = useState<RollMode>('normal')
  const [cover, setCover] = useState<Cover>(0)
  const [dc, setDc] = useState('')
  const stats = parseStats(c.stats)

  const others = all.filter((o) => o.id !== c.id && !isDefeated(o))
  const dist = (o: Combatant) => (c.pos && o.pos ? distanceFt(c.pos, o.pos) : null)
  // The creature itself can be picked too, for healing or buffing spells.
  const choices = [...others, c]
  const valid = picked.filter((id) => choices.some((o) => o.id === id))
  // With nothing picked, aim at the nearest enemy.
  const nearest = others
    .filter((o) => hostile(c, o))
    .sort((a, b) => (dist(a) ?? 999) - (dist(b) ?? 999))[0]
  const targets = valid.length ? valid : nearest ? [nearest.id] : []
  const toggle = (id: Id) => setPicked(valid.includes(id) ? valid.filter((x) => x !== id) : [...valid, id])

  const attacks: (StatAttack & { label: string })[] = pc
    ? pc.weapons.map((w) => {
        const mod = modifier(pc.abilities[w.ability])
        return { name: w.name, bonus: attackBonus(pc, w), damage: `${w.damage}${mod ? fmtMod(mod) : ''}`, type: weaponDamageType(w.name), label: w.name }
      })
    : stats.attacks.map((a) => ({ ...a, label: a.name }))

  const caster: Caster | null = pc
    ? (() => {
        const k = spellcasting(pc)
        return k && { ...k, level: pc.level }
      })()
    : stats.casting && { ...stats.casting, mod: stats.casting.attack - profBonus(stats.level ?? 1), level: stats.level ?? 1 }
  const spellNames = pc ? pc.spells.map((s) => s.name) : stats.spells
  // Spells sit under the part of the turn they take: action, bonus action or reaction.
  const spellsFor = (turn: 'action' | 'bonus' | 'reaction') => spellNames.filter((n) => castingTurn(findSpell(n)?.time ?? '1 action') === turn)
  const defenses = parseDefenses(c.kind === 'pc' ? '' : c.stats, c.defenses)
  const defenseText = [
    defenses.immune.length && `immune ${defenses.immune.join(', ')}`,
    defenses.resist.length && `resists ${defenses.resist.join(', ')}`,
    defenses.vulnerable.length && `vulnerable ${defenses.vulnerable.join(', ')}`,
  ]
    .filter(Boolean)
    .join(' · ')
  const used = c.used ?? {}
  const aim = (label: string, area?: string) => {
    const a = parseArea(area)
    return a && c.pos ? () => onAim({ casterId: c.id, label, ...a }) : null
  }

  const spellButton = (name: string) => (
    <SpellButton
      key={name}
      name={name}
      c={c}
      pc={pc}
      caster={caster}
      targets={targets}
      mode={mode}
      cover={cover}
      onAim={aim}
      distTo={(id) => dist(choices.find((o) => o.id === id)!)}
    />
  )

  return (
    <section className="actions-panel" aria-label={`Actions for ${c.name}`}>
      <div className="actions-head">
        <h3>{c.name}</h3>
        <span className="muted">
          AC {c.ac} · HP {c.hp}/{c.maxHp}
          {pc && ` · ${pc.className} ${pc.level} · Passive Perception ${passivePerception(pc)}`}
        </span>
        <span className="spacer" />
        <button
          className={`chip toggle ${c.hidden ? 'on' : ''}`}
          aria-pressed={!!c.hidden}
          title="Hide this creature from the player screen"
          onClick={() => act.updateCombatant(c.id, { hidden: !c.hidden })}
        >
          Hidden from players
        </button>
      </div>

      <div className="actions-row">
        <span className="muted">This turn</span>
        {(['action', 'bonus', 'reaction'] as const).map((k) => (
          <button
            key={k}
            className={`chip toggle used ${used[k] ? 'on' : ''}`}
            aria-pressed={!!used[k]}
            title={`${used[k] ? 'Used' : 'Available'}: click to toggle. Resets at the start of this creature's turn.`}
            onClick={() => act.updateCombatant(c.id, { used: { ...used, [k]: !used[k] } })}
          >
            {k === 'action' ? 'Action' : k === 'bonus' ? 'Bonus action' : 'Reaction'}
          </button>
        ))}
        {stats.legendary > 0 && (
          <Counter label="Legendary actions" left={stats.legendary - (c.legendaryUsed ?? 0)} max={stats.legendary} onUse={(n) => act.updateCombatant(c.id, { legendaryUsed: stats.legendary - n })} />
        )}
        {stats.legendaryResist > 0 && (
          <Counter
            label="Legendary resistance"
            left={stats.legendaryResist - (c.legendaryResistUsed ?? 0)}
            max={stats.legendaryResist}
            onUse={(n) => act.updateCombatant(c.id, { legendaryResistUsed: stats.legendaryResist - n })}
          />
        )}
      </div>

      <div className="actions-row">
        <label className="stat">
          <span>Speed</span>
          <NumField label="Speed in feet" min={0} value={speedOf(c)} onCommit={(v) => act.updateCombatant(c.id, { speed: v })} />
        </label>
        <span className="muted">{movementLeft(c)} ft left</span>
        <button className={`chip toggle ${c.dashed ? 'on' : ''}`} aria-pressed={!!c.dashed} title="Dash: double movement this turn" onClick={() => act.updateCombatant(c.id, { dashed: !c.dashed })}>
          Dash
        </button>
        <button
          className={`chip toggle ${c.disengaged ? 'on' : ''}`}
          aria-pressed={!!c.disengaged}
          title="Disengage: moving away does not provoke opportunity attacks this turn"
          onClick={() => act.updateCombatant(c.id, { disengaged: !c.disengaged })}
        >
          Disengage
        </button>
        <span className="spacer" />
        <select aria-label="Target cover" title="Cover adds to the target's AC and DEX saves" value={cover} onChange={(e) => setCover(Number(e.target.value) as Cover)}>
          <option value={0}>No cover</option>
          <option value={2}>Half cover +2</option>
          <option value={5}>¾ cover +5</option>
        </select>
        <select aria-label="Roll mode" value={mode} onChange={(e) => setMode(e.target.value as RollMode)}>
          <option value="normal">Normal</option>
          <option value="adv">Advantage</option>
          <option value="dis">Disadvantage</option>
        </select>
      </div>

      <div className="actions-targets">
        <span className="muted">Targets</span>
        {others.length === 0 && <span className="muted">No one else in the fight</span>}
        {choices.map((o) => (
          <button key={o.id} className={`chip target ${o.kind} ${targets.includes(o.id) ? 'on' : ''}`} aria-pressed={targets.includes(o.id)} onClick={() => toggle(o.id)}>
            {o.id === c.id ? 'Self' : o.name}
            <em>
              AC {o.ac}
              {o.id !== c.id && dist(o) !== null && ` · ${dist(o)} ft`}
            </em>
          </button>
        ))}
        {valid.length > 0 && (
          <button className="chip" onClick={() => setPicked([])} title="Back to the nearest enemy">
            Clear
          </button>
        )}
      </div>

      {(attacks.length > 0 || stats.saves.length > 0) && (
        <div className="actions-group">
          <span className="muted">
            Actions{used.action && ' · used this turn'}
            {mode !== 'normal' && ` (${mode === 'adv' ? 'advantage' : 'disadvantage'})`}
          </span>
          {attacks.map((a, i) => (
            <button
              key={i}
              className="btn attack"
              disabled={targets.length === 0}
              title={a.type ? `${a.type} damage` : undefined}
              onClick={() => {
                attackTargets(c, targets, a, mode, cover)
                markUsed(c.id, 'action')
              }}
            >
              {a.label} <strong>{fmtMod(a.bonus)}</strong> <span className="muted">{a.damage}{a.extra && ` + ${a.extra}`}</span>
            </button>
          ))}
          {stats.saves.map((e, i) => {
            const spent = c.spent?.[e.name] !== undefined
            const aimIt = aim(e.name, e.area)
            return (
              <span key={`s${i}`} className="spell-cast">
                <button
                  className="btn attack"
                  disabled={targets.length === 0 || spent}
                  title={spent ? `Spent: recharges on a ${e.recharge}+ at the start of its turn` : 'Each target rolls a saving throw'}
                  onClick={() => {
                    saveTargets(c, targets, e, mode, cover)
                    markUsed(c.id, 'action')
                  }}
                >
                  {e.name} <strong>DC {e.dc} {abilityLabel(e.ability)}</strong>
                  {e.damage && <span className="muted"> {e.damage}{e.type && ` ${e.type}`}{e.half ? ', half on save' : ''}</span>}
                  {spent && <span className="muted"> · recharging</span>}
                </button>
                {aimIt && !spent && (
                  <button className="btn" title={`Place the ${e.area} on the grid`} onClick={aimIt}>
                    Aim
                  </button>
                )}
              </span>
            )
          })}
          {pc && pc.weapons.length === 0 && <span className="muted">Add weapons on the Party tab.</span>}
        </div>
      )}

      {spellsFor('action').length > 0 && (
        <div className="actions-group">
          <span className="muted">
            Spells
            {caster && ` · save DC ${caster.dc} · attack ${fmtMod(caster.attack)}`}
          </span>
          {pc && <SlotPips pc={pc} />}
          {spellsFor('action').map(spellButton)}
        </div>
      )}

      {(spellsFor('bonus').length > 0 || stats.bonusActions.length > 0) && (
        <div className="actions-group">
          <span className="muted">Bonus actions{used.bonus && ' · used this turn'}</span>
          {spellsFor('bonus').map(spellButton)}
          {stats.bonusActions.map((text) => (
            <FeatureButton key={text} c={c} text={text} turn="bonus" />
          ))}
        </div>
      )}

      {(spellsFor('reaction').length > 0 || stats.reactions.length > 0) && (
        <div className="actions-group">
          <span className="muted">Reactions{used.reaction && ' · used this round'}</span>
          {spellsFor('reaction').map(spellButton)}
          {stats.reactions.map((text) => (
            <FeatureButton key={text} c={c} text={text} turn="reaction" />
          ))}
        </div>
      )}

      <div className="actions-group">
        <span className="muted">Saving throws</span>
        <input className="num" type="number" min={1} placeholder="DC" aria-label="Save DC" title="DC to beat (optional)" value={dc} onChange={(e) => setDc(e.target.value)} />
        {ABILITIES.map((a) => (
          <button key={a.key} className="btn" title={`${a.name} save`} onClick={() => rollOwnSave(c, a.key, mode, dc.trim() ? Number(dc) : null)}>
            {a.label} {fmtMod(combatantSaveBonus(c, a.key))}
          </button>
        ))}
      </div>

      <div className="actions-group">
        <span className="muted">Damage defences {defenseText ? `· ${defenseText}` : '· none'}</span>
        <TextField
          className="grow"
          label="Extra defences"
          placeholder="e.g. resist fire; immune poison; vulnerable cold"
          value={c.defenses ?? ''}
          onCommit={(v) => act.updateCombatant(c.id, { defenses: v })}
        />
      </div>

      {c.stats && (
        <details className="stat-block" open={!pc}>
          <summary>Stat block</summary>
          <p>{c.stats}</p>
        </details>
      )}
    </section>
  )
}

function Counter({ label, left, max, onUse }: { label: string; left: number; max: number; onUse: (left: number) => void }) {
  return (
    <span className="counter" title={`${label}: ${left} of ${max} left`}>
      {label}
      <button className="chip" disabled={left <= 0} onClick={() => onUse(left - 1)} aria-label={`Use one of ${label}`}>
        {left}/{max} · use
      </button>
      {left < max && (
        <button className="chip" onClick={() => onUse(max)} aria-label={`Reset ${label}`}>
          reset
        </button>
      )}
    </span>
  )
}

function SlotPips({ pc }: { pc: PlayerCharacter }) {
  const slots = pc.slots.map((s, i) => ({ ...s, i })).filter((s) => s.max > 0)
  if (slots.length === 0) return null
  return (
    <span className="slot-pips" title="Spell slots left">
      {slots.map((s) => (
        <span key={s.i}>
          {ORDINAL[s.i]} <strong>{s.max - s.used}</strong>/{s.max}
        </span>
      ))}
    </span>
  )
}

/** A bonus action or reaction from a stat block: logs it and marks that part of the turn used. */
function FeatureButton({ c, text, turn }: { c: Combatant; text: string; turn: 'bonus' | 'reaction' }) {
  return (
    <button
      className="btn"
      title="Logs it and marks it used"
      onClick={() => {
        useStore.getState().addLog(`${c.name}: ${text}`)
        markUsed(c.id, turn)
      }}
    >
      {text}
    </button>
  )
}

function SpellButton({
  name,
  c,
  pc,
  caster,
  targets,
  mode,
  cover,
  onAim,
  distTo,
}: {
  name: string
  c: Combatant
  pc?: PlayerCharacter
  caster: Caster | null
  targets: Id[]
  mode: RollMode
  cover: Cover
  onAim: (label: string, area?: string) => (() => void) | null
  distTo: (id: Id) => number | null
}) {
  const spell = findSpell(name)
  const firstSlot = (s: SrdSpell) => (pc ? pc.slots.findIndex((sl, i) => i >= s.level - 1 && sl.max > sl.used) + 1 : s.level)
  const [slot, setSlot] = useState(() => (spell && spell.level > 0 ? Math.max(spell.level, firstSlot(spell)) : 0))
  if (!spell || !caster) {
    return (
      <button
        className="btn"
        onClick={() => {
          useStore.getState().addLog(`${c.name} casts ${name}`)
          markUsed(c.id, 'action')
        }}
        title="Not in the SRD list: logged only"
      >
        {name}
      </button>
    )
  }
  const damage = spellDamage(spell, caster.level, slot || spell.level, caster.mod)
  const heal = spellHealing(spell, slot || spell.level, caster.mod)
  const range = rangeFeet(spell.range)
  const tooFar = range !== null && targets.some((id) => (distTo(id) ?? 0) > range)
  const what = spell.attack ? `attack ${fmtMod(caster.attack)}` : spell.save ? `${abilityLabel(spell.save)} save` : heal ? 'heal' : ''
  const upcastLevels = pc ? pc.slots.map((_, i) => i + 1).filter((l) => l >= spell.level && pc.slots[l - 1].max > 0) : []
  const noSlot = pc && spell.level > 0 && !(pc.slots[slot - 1] && pc.slots[slot - 1].used < pc.slots[slot - 1].max)
  const aimIt = onAim(spell.name, spell.area)

  return (
    <span className="spell-cast" title={`${spell.summary} ${spell.time}, ${spell.range}, ${spell.duration}.`}>
      <button
        className={`btn attack ${tooFar ? 'warn' : ''}`}
        disabled={targets.length === 0 && !!(spell.attack || spell.save || damage)}
        onClick={() => castSpell(c, spell, slot || spell.level, targets, mode, caster, pc, cover)}
      >
        {spell.name}
        <span className="muted">
          {' '}
          {spell.level === 0 ? 'cantrip' : ORDINAL[spell.level - 1]}
          {what && ` · ${what}`}
          {(damage || heal) && ` · ${damage ?? heal}`}
          {spell.area && ` · ${spell.area}`}
          {tooFar && ` · out of range (${range} ft)`}
          {noSlot && ' · no slot'}
        </span>
      </button>
      {aimIt && (
        <button className="btn" title={`Place the ${spell.area} on the grid to pick its targets`} onClick={aimIt}>
          Aim
        </button>
      )}
      {spell.level > 0 && upcastLevels.length > 1 && (
        <select aria-label={`Slot level for ${spell.name}`} value={slot} onChange={(e) => setSlot(Number(e.target.value))}>
          {upcastLevels.map((l) => (
            <option key={l} value={l}>
              {ORDINAL[l - 1]}
            </option>
          ))}
        </select>
      )}
    </span>
  )
}
