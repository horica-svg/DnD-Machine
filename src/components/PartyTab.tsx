import { useState } from 'react'
import type { Id, PlayerCharacter, Spell, Weapon } from '../domain/types'
import { CLASS_PRESETS, findClassPreset } from '../domain/classes'
import type { Check } from '../domain/characters'
import {
  ABILITIES,
  CHECKS,
  LEVEL_XP,
  SKILLS,
  attackBonus,
  canLevelUp,
  checkBonus,
  classSaveProfs,
  fmtMod,
  groupSucceeds,
  levelUpHp,
  modifier,
  passivePerception,
  profBonus,
  saveBonus,
  skillBonus,
} from '../domain/characters'
import { newId } from '../domain/combat'
import { roll } from '../domain/dice'
import { availableSpells, canAddSpell, findSpell, maxSpellLevel, shortRestSlots, slotsForLevel, spellAllowance } from '../domain/spells'
import { useStore } from '../store'
import { MODE_DICE, MODE_NOTE, type RollMode } from './combatRolls'
import { NumField, Pips } from './fields'

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th']

export function PartyTab() {
  const party = useStore((s) => s.party)
  const act = useStore.getState()
  const [resting, setResting] = useState(false)

  return (
    <div className="page">
      <div className="toolbar">
        <h2>Party</h2>
        <span className="spacer" />
        <button className="btn" disabled={party.length === 0} onClick={() => setResting(true)}>
          Short rest
        </button>
        <button
          className="btn"
          disabled={party.length === 0}
          onClick={() => confirm('Restore all hit points and spell slots?') && act.longRest()}
        >
          Long rest
        </button>
        <button className="btn primary" onClick={act.addPc}>
          Add character
        </button>
      </div>
      {party.length === 0 ? (
        <p className="empty">
          No characters yet. Add your players' characters here once and reuse them every session.
        </p>
      ) : (
        <>
          {resting && <ShortRest onDone={() => setResting(false)} />}
          <GroupChecks party={party} />
          <div className="cards">
            {party.map((pc) => (
              <PcCard key={pc.id} pc={pc} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

type Setter = (patch: Partial<PlayerCharacter>) => void

function AbilityRow({ pc, set }: { pc: PlayerCharacter; set: Setter }) {
  return (
    <div className="abilities">
      {ABILITIES.map(({ key, label, name }) => (
        <label key={key} className="ability" title={name}>
          <span className="muted">{label}</span>
          <NumField
            label={`${name} score`}
            min={1}
            max={30}
            value={pc.abilities[key]}
            onCommit={(v) => set({ abilities: { ...pc.abilities, [key]: v } })}
          />
          <span className="ability-mod">{fmtMod(modifier(pc.abilities[key]))}</span>
        </label>
      ))}
    </div>
  )
}


/** Rolls a d20 check through the dice roller, records it in the session log and returns the total. */
function rollCheck(pc: PlayerCharacter, label: string, bonus: number, mode: RollMode = 'normal', dc: number | null = null) {
  const act = useStore.getState()
  act.rollDice(`${MODE_DICE[mode]}${fmtMod(bonus)}`)
  const r = useStore.getState().rolls[0]
  const outcome = dc === null ? '' : ` vs DC ${dc}: ${r.total >= dc ? 'success' : 'failure'}`
  act.addLog(`${pc.name || 'Character'}: ${label}${MODE_NOTE[mode]} ${r.total} (${r.detail})${outcome}`)
  return r.total
}

/** One check for the whole party: each character adds their own bonus, compared with an optional DC. */
function GroupChecks({ party }: { party: PlayerCharacter[] }) {
  const [checkId, setCheckId] = useState('skill:perception')
  const [mode, setMode] = useState<RollMode>('normal')
  const [dc, setDc] = useState('')
  const [results, setResults] = useState<Record<Id, number>>({})
  const check = CHECKS.find((c) => c.id === checkId)!
  const target = dc.trim() === '' ? null : Number(dc)
  const rollFor = (pc: PlayerCharacter) => {
    const total = rollCheck(pc, check.label, checkBonus(pc, check), mode, target)
    setResults((r) => ({ ...r, [pc.id]: total }))
  }
  const rolled = party.filter((pc) => pc.id in results)
  const passed = target === null ? 0 : rolled.filter((pc) => results[pc.id] >= target).length
  const groups: [string, Check['kind']][] = [['Ability checks', 'ability'], ['Skills', 'skill'], ['Saving throws', 'save']]

  return (
    <section className="card group-checks">
      <div className="check-controls">
        <h3>Checks</h3>
        <select
          aria-label="Check"
          value={checkId}
          onChange={(e) => {
            setCheckId(e.target.value)
            setResults({})
          }}
        >
          {groups.map(([label, kind]) => (
            <optgroup key={kind} label={label}>
              {CHECKS.filter((c) => c.kind === kind).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <select aria-label="Roll mode" value={mode} onChange={(e) => setMode(e.target.value as RollMode)}>
          <option value="normal">Normal</option>
          <option value="adv">Advantage</option>
          <option value="dis">Disadvantage</option>
        </select>
        <input className="num" type="number" min={1} placeholder="DC" aria-label="Difficulty class" title="Difficulty class (optional)" value={dc} onChange={(e) => setDc(e.target.value)} />
        <button className="btn primary" onClick={() => party.forEach(rollFor)}>
          Roll for everyone
        </button>
      </div>
      <table className="grid">
        <tbody>
          {party.map((pc) => {
            const total = results[pc.id]
            return (
              <tr key={pc.id}>
                <td className="grow">{pc.name || 'Character'}</td>
                <td className="muted" title="Bonus added to the d20">
                  {fmtMod(checkBonus(pc, check))}
                </td>
                <td>
                  <button className="btn" onClick={() => rollFor(pc)}>
                    Roll
                  </button>
                </td>
                <td className="check-result">
                  {total !== undefined && <strong>{total}</strong>}
                  {total !== undefined && target !== null && (
                    <span className={total >= target ? 'pass' : 'fail'}>{total >= target ? ' Success' : ' Failure'}</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {target !== null && party.length > 1 && rolled.length === party.length && (
        <p className={groupSucceeds(passed, party.length) ? 'pass' : 'fail'}>
          Group check: {passed} of {party.length} succeed, so the group {groupSucceeds(passed, party.length) ? 'succeeds' : 'fails'}.
        </p>
      )}
    </section>
  )
}

/** Rolls weapon damage: the weapon's dice plus the ability modifier. */
function rollDamage(pc: PlayerCharacter, w: Weapon) {
  const act = useStore.getState()
  const error = act.rollDice(`${w.damage}${fmtMod(modifier(pc.abilities[w.ability]))}`)
  if (error) return act.addLog(`${w.name}: ${error}`, 'alert')
  const r = useStore.getState().rolls[0]
  act.addLog(`${pc.name || 'Character'}: ${w.name} damage ${Math.max(0, r.total)} (${r.detail})`)
}

function WeaponsPanel({ pc, set, mode }: { pc: PlayerCharacter; set: Setter; mode: RollMode }) {
  const [name, setName] = useState('')
  const [ability, setAbility] = useState<Weapon['ability']>('str')
  const [damage, setDamage] = useState('1d8')

  const add = () => {
    const n = name.trim()
    if (!n) return
    const weapon: Weapon = { id: newId(), name: n, ability, proficient: true, damage: damage.trim() || '1d4' }
    set({ weapons: [...pc.weapons, weapon] })
    setName('')
  }
  const patch = (id: Id, p: Partial<Weapon>) => set({ weapons: pc.weapons.map((w) => (w.id === id ? { ...w, ...p } : w)) })

  return (
    <div className="weapons">
      <div className="slots-head">
        <span className="muted">Weapons</span>
      </div>
      <div className="spell-add">
        <input
          placeholder="Weapon name"
          aria-label="Weapon name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <select aria-label="Weapon ability" value={ability} onChange={(e) => setAbility(e.target.value as Weapon['ability'])}>
          <option value="str">STR (melee)</option>
          <option value="dex">DEX (finesse / ranged)</option>
        </select>
        <input
          className="weapon-dice"
          placeholder="1d8"
          aria-label="Weapon damage dice"
          value={damage}
          onChange={(e) => setDamage(e.target.value)}
        />
        <button className="btn" onClick={add} disabled={!name.trim()}>
          Add weapon
        </button>
      </div>
      {pc.weapons.length > 0 && (
        <ul className="spell-list">
          {pc.weapons.map((w) => (
            <li key={w.id} className="spell">
              <span className="spell-name">
                {w.name}{' '}
                <span className="muted">
                  ({w.ability.toUpperCase()}, {w.damage}
                  {fmtMod(modifier(pc.abilities[w.ability]))})
                </span>
              </span>
              <label className="spell-prep">
                <input type="checkbox" checked={w.proficient} onChange={(e) => patch(w.id, { proficient: e.target.checked })} />
                proficient
              </label>
              <button className="btn" title="Roll the attack" onClick={() => rollCheck(pc, `${w.name} attack`, attackBonus(pc, w), mode)}>
                Attack {fmtMod(attackBonus(pc, w))}
              </button>
              <button className="btn" title="Roll the damage" onClick={() => rollDamage(pc, w)}>
                Damage
              </button>
              <button
                className="icon-btn"
                aria-label={`Remove ${w.name}`}
                title="Remove weapon"
                onClick={() => set({ weapons: pc.weapons.filter((x) => x.id !== w.id) })}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Short rest: each character may spend hit dice; finishing restores warlock pact slots. */
export function ShortRest({ onDone }: { onDone: () => void }) {
  const party = useStore((s) => s.party)
  const act = useStore.getState()
  const finish = () => {
    for (const pc of party) if (shortRestSlots(pc) !== pc.slots) act.updatePc(pc.id, { slots: shortRestSlots(pc) })
    act.addLog('The party takes a short rest', 'alert')
    onDone()
  }
  return (
    <section className="card short-rest" aria-label="Short rest">
      <div className="check-controls">
        <h3>Short rest</h3>
        <span className="muted">1 hour. Spend hit dice to heal; warlocks get their spell slots back.</span>
      </div>
      <table className="grid">
        <tbody>
          {party.map((pc) => {
            const die = findClassPreset(pc.className)?.hitDie ?? 8
            const left = pc.level - pc.hitDiceUsed
            return (
              <tr key={pc.id}>
                <td className="grow">{pc.name || 'Character'}</td>
                <td className="muted">
                  HP {pc.hp}/{pc.maxHp}
                </td>
                <td className="muted">
                  {left} of {pc.level} hit dice
                </td>
                <td>
                  <button className="btn" disabled={left <= 0 || pc.hp >= pc.maxHp} onClick={() => spendHitDie(pc, (p) => act.updatePc(pc.id, p))}>
                    Spend d{die}
                    {fmtMod(modifier(pc.abilities.con))}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="check-controls">
        <button className="btn primary" onClick={finish}>
          Finish short rest
        </button>
        <button className="btn" onClick={onDone}>
          Cancel
        </button>
      </div>
    </section>
  )
}

/** Spends one hit die: rolls it plus CON modifier and heals that much. */
function spendHitDie(pc: PlayerCharacter, set: Setter) {
  const die = findClassPreset(pc.className)?.hitDie ?? 8
  const r = roll(`1d${die}${fmtMod(modifier(pc.abilities.con))}`)
  const heal = Math.max(0, r.total)
  set({ hp: Math.min(pc.maxHp, pc.hp + heal), hitDiceUsed: pc.hitDiceUsed + 1 })
  useStore.getState().addLog(`${pc.name || 'Character'} spends a hit die and heals ${heal} (${r.detail})`)
}

function ChecksPanel({
  pc,
  set,
  mode,
  setMode,
}: {
  pc: PlayerCharacter
  set: Setter
  mode: RollMode
  setMode: (m: RollMode) => void
}) {
  const die = findClassPreset(pc.className)?.hitDie ?? 8
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item])
  const hitDiceLeft = pc.level - pc.hitDiceUsed

  return (
    <details className="checks">
      <summary className="muted">Saves, skills, hit dice and status</summary>
      <div className="check-status">
        <label className="stat">
          <span>Rolls</span>
          <select aria-label="Roll mode" value={mode} onChange={(e) => setMode(e.target.value as RollMode)}>
            <option value="normal">Normal</option>
            <option value="adv">Advantage</option>
            <option value="dis">Disadvantage</option>
          </select>
        </label>
        <label className="spell-prep">
          <input type="checkbox" checked={pc.inspiration} onChange={(e) => set({ inspiration: e.target.checked })} />
          Inspiration
        </label>
        <span className="stat" title="Each level gives -2 to checks, saves and attacks. A long rest removes one level.">
          <span>Exhaustion</span>
          <Pips label="Exhaustion level" tone="bad" total={6} filled={pc.exhaustion} onChange={(n) => set({ exhaustion: n })} />
        </span>
      </div>
      <div className="check-group">
        <span className="muted">Saving throws</span>
        {ABILITIES.map((a) => (
          <div key={a.key} className="check-row">
            <label>
              <input
                type="checkbox"
                checked={pc.saveProfs.includes(a.key)}
                onChange={() => set({ saveProfs: toggle(pc.saveProfs, a.key) })}
              />{' '}
              {a.name}
            </label>
            <button className="btn" onClick={() => rollCheck(pc, `${a.name} save`, saveBonus(pc, a.key), mode)}>
              {fmtMod(saveBonus(pc, a.key))}
            </button>
          </div>
        ))}
      </div>
      <div className="check-group">
        <span className="muted">Skills</span>
        {SKILLS.map((s) => (
          <div key={s.key} className="check-row">
            <label>
              <input
                type="checkbox"
                aria-label={`${s.name} proficiency`}
                checked={pc.skillProfs.includes(s.key)}
                onChange={() =>
                  set({
                    skillProfs: toggle(pc.skillProfs, s.key),
                    // Expertise needs proficiency, so dropping proficiency drops expertise too.
                    expertSkills: pc.skillProfs.includes(s.key) ? pc.expertSkills.filter((x) => x !== s.key) : pc.expertSkills,
                  })
                }
              />{' '}
              {s.name} <span className="muted">({ABILITIES.find((a) => a.key === s.ability)!.label})</span>
            </label>
            {pc.skillProfs.includes(s.key) && (
              <label className="spell-prep" title="Expertise doubles the proficiency bonus">
                <input
                  type="checkbox"
                  aria-label={`${s.name} expertise`}
                  checked={pc.expertSkills.includes(s.key)}
                  onChange={() => set({ expertSkills: toggle(pc.expertSkills, s.key) })}
                />
                expert
              </label>
            )}
            <button className="btn" onClick={() => rollCheck(pc, s.name, skillBonus(pc, s.key), mode)}>
              {fmtMod(skillBonus(pc, s.key))}
            </button>
          </div>
        ))}
      </div>
      <div className="hitdice">
        <span className="muted">
          Hit dice d{die}: {hitDiceLeft} of {pc.level} left
        </span>
        <Pips label="Hit dice spent" total={pc.level} filled={pc.hitDiceUsed} onChange={(n) => set({ hitDiceUsed: n })} />
        <button className="btn" disabled={hitDiceLeft <= 0} onClick={() => spendHitDie(pc, set)}>
          Short rest: spend a hit die
        </button>
      </div>
    </details>
  )
}

/**
 * Shown after a level-up: the class's spells, newly unlocked levels first, with how many
 * cantrips and spells the character may now have.
 */
function NewSpells({ pc, set, from, onDone }: { pc: PlayerCharacter; set: Setter; from: number; onDone: () => void }) {
  const options = availableSpells(pc.className, pc.level)
  const allowance = spellAllowance(pc)
  const top = maxSpellLevel(pc.className, pc.level)
  const unlocked = top > maxSpellLevel(pc.className, from - 1) ? top : null
  const levels = [...new Set(options.map((s) => s.level))].sort((a, b) => (a === unlocked ? -1 : b === unlocked ? 1 : b - a))
  return (
    <div className="new-spells" role="region" aria-label="New spells">
      <div className="check-controls">
        <h3>
          Level {pc.level} {pc.className}: spells
        </h3>
        {allowance && (
          <span className="muted">
            {limitsText(pc)}
            {unlocked && ` · ${ORDINAL[unlocked - 1]}-level spells are new`}
          </span>
        )}
        <span className="spacer" />
        <button className="btn" onClick={onDone}>
          Done
        </button>
      </div>
      <SpellPicker pc={pc} set={set} levels={levels} unlocked={unlocked} />
    </div>
  )
}

/** "Cantrips 1/3 · spellbook 4/6 · prepares 3": the character's spell limits and what they have. */
function limitsText(pc: PlayerCharacter) {
  const a = spellAllowance(pc)
  if (!a) return ''
  const cantrips = pc.spells.filter((s) => s.level === 0).length
  const levelled = pc.spells.length - cantrips
  const parts = [a.cantrips > 0 && `cantrips ${cantrips}/${a.cantrips}`, `${a.label} ${levelled}/${a.limit}`, a.label === 'spellbook' && `prepares ${a.spells}`]
  const text = parts.filter(Boolean).join(' · ')
  return text[0].toUpperCase() + text.slice(1)
}

const sortSpells = (list: Spell[]) => [...list].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))

/**
 * The class's spells as chips: click to add, click again to remove. Adding stops at the
 * class's limit for cantrips and for levelled spells.
 */
function SpellPicker({ pc, set, levels, unlocked = null }: { pc: PlayerCharacter; set: Setter; levels?: number[]; unlocked?: number | null }) {
  const options = availableSpells(pc.className, pc.level)
  const shown = levels ?? [...new Set(options.map((s) => s.level))]
  const toggle = (name: string, level: number) => {
    const has = pc.spells.find((s) => s.name === name)
    if (has) return set({ spells: pc.spells.filter((s) => s.id !== has.id) })
    if (canAddSpell(pc, level)) set({ spells: sortSpells([...pc.spells, { id: newId(), name, level, prepared: false }]) })
  }
  return shown.map((lvl) => {
    const full = !canAddSpell(pc, lvl)
    return (
      <div key={lvl} className={`spell-browse-level ${lvl === unlocked ? 'fresh' : ''}`}>
        <span className="muted">
          {lvl === 0 ? 'Cantrips' : `${ORDINAL[lvl - 1]} level`}
          {lvl === unlocked && ' (new)'}
          {full && ` · limit reached: remove one to pick another`}
        </span>
        {options
          .filter((s) => s.level === lvl)
          .map((s) => {
            const has = pc.spells.some((x) => x.name === s.name)
            return (
              <button
                key={s.name}
                className={`chip pick ${has ? 'on' : ''}`}
                aria-pressed={has}
                disabled={!has && full}
                title={`${has ? 'Click to remove. ' : ''}${s.summary} (${s.school}, ${s.range})`}
                onClick={() => toggle(s.name, s.level)}
              >
                {has ? '✓ ' : '+ '}
                {s.name}
              </button>
            )
          })}
      </div>
    )
  })
}

function SpellSection({ pc, set }: { pc: PlayerCharacter; set: Setter }) {
  const act = useStore.getState()
  const [name, setName] = useState('')
  const [level, setLevel] = useState(0)

  /** Uses the lowest available slot at or above the spell's level. Cantrips cost nothing. */
  const cast = (s: Spell) => {
    if (s.level === 0) return act.addLog(`${pc.name || 'Character'} casts ${s.name}`)
    const idx = pc.slots.findIndex((sl, i) => i >= s.level - 1 && sl.max > sl.used)
    if (idx < 0) return act.addLog(`${pc.name || 'Character'} has no spell slot left for ${s.name}`, 'alert')
    set({ slots: pc.slots.map((sl, i) => (i === idx ? { ...sl, used: sl.used + 1 } : sl)) })
    act.addLog(`${pc.name || 'Character'} casts ${s.name} using a ${ORDINAL[idx]}-level slot`)
  }
  const preset = findClassPreset(pc.className)
  const castAbility = preset?.spellAbility ?? null
  const castMod = castAbility ? modifier(pc.abilities[castAbility]) : 0
  const prof = profBonus(pc.level)

  const addSpell = (n: string, lvl: number) => {
    if (pc.spells.some((s) => s.name.toLowerCase() === n.toLowerCase())) return
    if (!canAddSpell(pc, lvl)) return act.addLog(`${pc.name || 'Character'} is at the ${lvl === 0 ? 'cantrip' : 'spell'} limit: remove one first`, 'alert')
    set({ spells: sortSpells([...pc.spells, { id: newId(), name: n, level: lvl, prepared: false }]) })
  }
  const add = () => {
    const n = name.trim()
    if (!n) return
    const srd = findSpell(n)
    addSpell(srd?.name ?? n, srd?.level ?? level)
    setName('')
  }
  const options = availableSpells(pc.className, pc.level)
  const allowance = spellAllowance(pc)

  return (
    <div className="spells">
      <div className="slots-head">
        <span className="muted">Spells</span>
        {castAbility && (
          <span className="muted" style={{ fontSize: '0.85em' }}>
            Save DC {8 + prof + castMod} · Attack {fmtMod(prof + castMod)} ({castAbility.toUpperCase()})
          </span>
        )}
      </div>
      <div className="spell-add">
        <input
          placeholder="Spell name or search"
          aria-label="Spell name"
          list={`spells-${pc.id}`}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            const srd = findSpell(e.target.value)
            if (srd) setLevel(srd.level)
          }}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <datalist id={`spells-${pc.id}`}>
          {options.map((s) => (
            <option key={s.name} value={s.name} label={s.level === 0 ? 'Cantrip' : `${ORDINAL[s.level - 1]} level`} />
          ))}
        </datalist>
        <select aria-label="Spell level" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
          {Array.from({ length: 10 }, (_, i) => (
            <option key={i} value={i}>
              {i === 0 ? 'Cantrip' : `${ORDINAL[i - 1]} level`}
            </option>
          ))}
        </select>
        <button className="btn" onClick={add} disabled={!name.trim()}>
          Add spell
        </button>
      </div>
      {options.length > 0 && (
        <details className="spell-browser" open={allowance ? pc.spells.length === 0 : false}>
          <summary className="muted">
            {pc.className} spells up to {maxSpellLevel(pc.className, pc.level) ? `${ORDINAL[maxSpellLevel(pc.className, pc.level) - 1]} level` : 'cantrips'}
            {allowance && ` · ${limitsText(pc)}`}
          </summary>
          <SpellPicker pc={pc} set={set} />
        </details>
      )}
      {pc.spells.length > 0 && (
        <ul className="spell-list">
          {pc.spells.map((s) => (
            <li key={s.id} className="spell">
              <span className="spell-level muted">{s.level === 0 ? 'Cantrip' : ORDINAL[s.level - 1]}</span>
              <span className="spell-name">{s.name}</span>
              <label className="spell-prep">
                <input
                  type="checkbox"
                  checked={s.prepared}
                  onChange={(e) => set({ spells: pc.spells.map((x) => (x.id === s.id ? { ...x, prepared: e.target.checked } : x)) })}
                />
                prepared
              </label>
              <button className="btn" onClick={() => cast(s)} title={s.level === 0 ? 'Cantrip: no slot used' : 'Uses a spell slot'}>
                Cast
              </button>
              <button
                className="icon-btn"
                aria-label={`Remove ${s.name}`}
                title="Remove spell"
                onClick={() => set({ spells: pc.spells.filter((x) => x.id !== s.id) })}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PcCard({ pc }: { pc: PlayerCharacter }) {
  const act = useStore.getState()
  const [editSlots, setEditSlots] = useState(false)
  const [mode, setMode] = useState<RollMode>('normal')
  const set = (patch: Partial<PlayerCharacter>) => act.updatePc(pc.id, patch)
  // Level the "new spells" panel was opened for; null when closed.
  const [newSpellsAt, setNewSpellsAt] = useState<number | null>(null)
  /** A level change sets the class's spell slots and opens that class's new spells. */
  const changeLevel = (level: number, patch: Partial<PlayerCharacter> = {}) => {
    set({ level, slots: slotsForLevel(pc.className, level, pc.slots), ...patch })
    if (level > pc.level && availableSpells(pc.className, level).length > 0) setNewSpellsAt(level)
  }
  const levelUp = () => {
    const gain = levelUpHp(pc)
    const level = pc.level + 1
    changeLevel(level, { maxHp: pc.maxHp + gain, hp: pc.hp + gain })
    const top = maxSpellLevel(pc.className, level)
    const newSpells = top > maxSpellLevel(pc.className, pc.level) ? ` ${ORDINAL[top - 1]}-level spells unlocked.` : ''
    act.addLog(`${pc.name || 'Character'} reaches level ${level} (+${gain} HP).${newSpells} Check class features by hand.`, 'alert')
  }
  const setSlot = (i: number, patch: Partial<PlayerCharacter['slots'][number]>) =>
    set({ slots: pc.slots.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  const hasSlots = pc.slots.some((s) => s.max > 0)
  const preset = findClassPreset(pc.className)

  return (
    <section className="card">
      <div className="card-head">
        <input className="name" placeholder="Character name" aria-label="Character name" value={pc.name} onChange={(e) => set({ name: e.target.value })} />
        <button
          className="icon-btn"
          aria-label={`Delete ${pc.name || 'character'}`}
          title="Delete character"
          onClick={() => confirm(`Delete ${pc.name || 'this character'}?`) && act.removePc(pc.id)}
        >
          ✕
        </button>
      </div>
      <div className="card-line">
        <input placeholder="Player" aria-label="Player" value={pc.player} onChange={(e) => set({ player: e.target.value })} />
        <input
          placeholder="Class"
          aria-label="Class"
          list="class-presets"
          value={pc.className}
          onChange={(e) => {
            const preset = findClassPreset(e.target.value)
            if (!preset) return set({ className: e.target.value })
            // Picking a preset sets the class's spell slots for the character's level.
            set({ className: preset.name, saveProfs: classSaveProfs(preset.name), slots: slotsForLevel(preset.name, pc.level, pc.slots) })
          }}
        />
        <datalist id="class-presets">
          {CLASS_PRESETS.map((c) => (
            <option key={c.name} value={c.name} />
          ))}
        </datalist>
        <label className="stat">
          <span>Lvl</span>
          <NumField label="Level" min={1} max={20} value={pc.level} onCommit={(v) => changeLevel(v)} />
        </label>
      </div>
      {preset && (
        <p className="muted" style={{ margin: '4px 0 8px', fontSize: '0.85em' }}>
          Hit die d{preset.hitDie} · Saves {preset.saves} · Primary {preset.primary} · Armour: {preset.armor}
        </p>
      )}
      <div className="xp-row">
        <label className="stat">
          <span>XP</span>
          <NumField label="Experience points" min={0} value={pc.xp} onCommit={(v) => set({ xp: v })} />
        </label>
        <span className="muted">{pc.level < 20 ? `Next level at ${LEVEL_XP[pc.level]}` : 'Maximum level'}</span>
        <button className="btn" disabled={!canLevelUp(pc)} onClick={levelUp}>
          Level up
        </button>
      </div>
      <AbilityRow pc={pc} set={set} />
      <ChecksPanel pc={pc} set={set} mode={mode} setMode={setMode} />
      <div className="stats">
        <label className="stat">
          <span>HP</span>
          <NumField label="Current hit points" min={0} max={pc.maxHp} value={pc.hp} onCommit={(v) => set({ hp: v })} />
        </label>
        <label className="stat">
          <span>Max</span>
          <NumField label="Maximum hit points" min={1} value={pc.maxHp} onCommit={(v) => set({ maxHp: v, hp: Math.min(pc.hp, v) })} />
        </label>
        <label className="stat">
          <span>Temp</span>
          <NumField label="Temporary hit points" min={0} value={pc.tempHp} onCommit={(v) => set({ tempHp: v })} />
        </label>
        <label className="stat">
          <span>AC</span>
          <NumField label="Armor class" min={0} value={pc.ac} onCommit={(v) => set({ ac: v })} />
        </label>
        <label className="stat">
          <span>Init</span>
          <NumField label="Initiative bonus" value={pc.initBonus} onCommit={(v) => set({ initBonus: v })} />
        </label>
        <span className="stat" title="Passive Perception: 10 + Perception bonus (calculated)">
          <span>PP</span>
          <span className="pp-value" aria-label="Passive Perception">
            {passivePerception(pc)}
          </span>
        </span>
      </div>

      <div className="slots">
        <div className="slots-head">
          <span className="muted">Spell slots</span>
          <button className="link" onClick={() => setEditSlots(!editSlots)}>
            {editSlots ? 'Done' : hasSlots ? 'Edit' : 'Set up'}
          </button>
        </div>
        {editSlots ? (
          <div className="slot-edit">
            {pc.slots.map((s, i) => (
              <label key={i} className="stat">
                <span>{ORDINAL[i]}</span>
                <NumField label={`${ORDINAL[i]}-level slots`} min={0} max={9} value={s.max} onCommit={(v) => setSlot(i, { max: v, used: Math.min(s.used, v) })} />
              </label>
            ))}
          </div>
        ) : (
          hasSlots && (
            <div className="slot-list">
              {pc.slots.map(
                (s, i) =>
                  s.max > 0 && (
                    <span key={i} className="slot">
                      <span className="muted">{ORDINAL[i]}</span>
                      <Pips label={`${ORDINAL[i]}-level slots used`} total={s.max} filled={s.used} onChange={(n) => setSlot(i, { used: n })} />
                    </span>
                  ),
              )}
            </div>
          )
        )}
      </div>

      <WeaponsPanel pc={pc} set={set} mode={mode} />

      {newSpellsAt !== null && <NewSpells pc={pc} set={set} from={newSpellsAt} onDone={() => setNewSpellsAt(null)} />}
      <SpellSection pc={pc} set={set} />

      <textarea className="auto-notes" placeholder="Notes: resistances, languages, hooks…" aria-label="Notes" value={pc.notes} onChange={(e) => set({ notes: e.target.value })} />
    </section>
  )
}
