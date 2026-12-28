import { useEffect, useRef, useState } from 'react'
import { isDefeated, sortCombatants } from '../domain/combat'
import { CONDITIONS, type Combatant, type CombatantKind } from '../domain/types'
import { findMonsterPreset, monsterInitBonus, monsterStats } from '../domain/monsters'
import { useStore } from '../store'
import type { Pos } from '../domain/grid'
import { statsXp, xpShare } from '../domain/xp'
import { CombatActions, type AimRequest } from './CombatActions'
import { openPlayerScreen } from './playerWindow'
import { CombatGrid } from './CombatGrid'
import { MonsterPresetList } from './EncountersTab'
import { ShortRest } from './PartyTab'
import { NumField, Pips, TextField } from './fields'

const KIND_LABEL: Record<CombatantKind, string> = { pc: 'PC', monster: 'Monster', npc: 'NPC' }

export function CombatTab() {
  const combat = useStore((s) => s.combat)
  const encounters = useStore((s) => s.encounters)
  const partySize = useStore((s) => s.party.length)
  const canUndo = useStore((s) => s.undoStack.length > 0)
  const act = useStore.getState()
  const [pick, setPick] = useState<{ id: string; turn: string | null } | null>(null)
  const [resting, setResting] = useState(false)
  // A new turn selects the creature whose turn it is, so its actions are on screen.
  const selectedId = pick && (pick.turn === combat.turnId || !combat.turnId) ? pick.id : combat.turnId
  const setSelectedId = (id: string) => setPick({ id, turn: combat.turnId })
  const order = sortCombatants(combat.combatants)
  const selected = order.find((c) => c.id === selectedId) ?? current(order, combat.turnId)
  // Targets picked for one creature at a time; picking for another creature drops them.
  const [targets, setTargets] = useState<{ owner: string; ids: string[]; area: Pos[] | null }>({ owner: '', ids: [], area: null })
  const [aim, setAim] = useState<AimRequest | null>(null)
  const mine = targets.owner === selected?.id ? targets : { owner: selected?.id ?? '', ids: [], area: null }
  const party = useStore((s) => s.party)
  const endCombat = () => {
    // XP for the monsters and NPCs that were defeated, split across the party.
    const defeated = combat.combatants.filter((c) => c.kind !== 'pc' && c.hp <= 0)
    const xp = defeated.reduce((sum, c) => sum + statsXp(c.stats), 0)
    act.endCombat()
    const each = xpShare(xp, party.length)
    if (each > 0 && confirm(`${defeated.length} defeated for ${xp} XP. Give ${each} XP to each of the ${party.length} characters?`)) act.awardXp(each)
  }
  const currentC = order.find((c) => c.id === combat.turnId)
  // Turn order is still one initiative list; the groups only separate players from everyone else.
  const players = order.filter((c) => c.kind === 'pc')
  const creatures = order.filter((c) => c.kind !== 'pc')

  return (
    <div className="combat">
      <header className="combat-head">
        <div className="round">
          <span className="round-label">Round</span>
          <span className="round-num">{combat.active ? combat.round : '—'}</span>
        </div>
        <div className="turn-now">
          {combat.active ? (
            <>
              <span className="muted">Current turn</span>
              <strong>{currentC?.name ?? '—'}</strong>
            </>
          ) : (
            <span className="muted">
              {order.length === 0
                ? 'Add combatants below, then start combat.'
                : 'Set initiative, then start combat.'}
            </span>
          )}
        </div>
        <div className="head-actions">
          {combat.active ? (
            <>
              <button className="btn primary big" onClick={act.nextTurn} title="Shortcut: N">
                Next turn
              </button>
              <button className="btn" onClick={endCombat}>
                End combat
              </button>
            </>
          ) : (
            <button className="btn primary big" onClick={act.startCombat} disabled={order.length === 0}>
              Start combat
            </button>
          )}
          <button className="btn" onClick={act.undo} disabled={!canUndo} title="Shortcut: Ctrl+Z">
            Undo
          </button>
        </div>
      </header>

      <div className="toolbar">
        <button className="btn" onClick={act.addPartyToCombat} disabled={partySize === 0}>
          Add party
        </button>
        <select
          aria-label="Add a saved encounter"
          value=""
          disabled={encounters.length === 0}
          onChange={(e) => e.target.value && act.loadEncounter(e.target.value)}
        >
          <option value="">
            {encounters.length === 0 ? 'No saved encounters' : 'Add saved encounter…'}
          </option>
          {encounters.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <button
          className="btn"
          onClick={act.rollMonsterInitiative}
          disabled={!order.some((c) => c.kind !== 'pc')}
          title="Rolls d20 + bonus for every monster and NPC"
        >
          Roll monster initiative
        </button>
        <button className="btn" disabled={partySize === 0 || combat.active} title="Spend hit dice between fights" onClick={() => setResting(!resting)}>
          Short rest
        </button>
        <button className="btn" onClick={openPlayerScreen} title="Opens a window for the players: the grid and turn order, without monster numbers">
          Player screen
        </button>
        <span className="spacer" />
        <button
          className="btn danger"
          disabled={order.length === 0}
          onClick={() => confirm('Remove everyone from combat?') && act.clearCombat()}
        >
          Clear
        </button>
      </div>

      {resting && <ShortRest onDone={() => setResting(false)} />}

      <AddForm />

      {order.length === 0 ? (
        <p className="empty">No one is in the fight yet.</p>
      ) : (
        <div className="combat-layout">
          <div className="groups">
            {players.length > 0 && (
              <Group title="Players" tone="pc" list={players} turnId={combat.turnId} selectedId={selected?.id ?? null} onSelect={setSelectedId} />
            )}
            {creatures.length > 0 && (
              <Group title="NPCs & monsters" tone="creature" list={creatures} turnId={combat.turnId} selectedId={selected?.id ?? null} onSelect={setSelectedId} />
            )}
          </div>
          <div className="combat-side">
            <CombatGrid
              list={order}
              selectedId={selected?.id ?? null}
              turnId={combat.turnId}
              onSelect={setSelectedId}
              aim={aim}
              area={mine.area}
              onAimed={(squares) => {
                const caster = aim?.casterId ?? ''
                setAim(null)
                if (!squares) return
                const inside = order.filter((c) => c.pos && squares.some((p) => p.x === c.pos!.x && p.y === c.pos!.y)).map((c) => c.id)
                setTargets({ owner: caster, ids: inside, area: squares })
                act.addLog(`${order.find((c) => c.id === caster)?.name ?? 'Area'}: ${inside.length} creature${inside.length === 1 ? '' : 's'} in the area`)
              }}
            />
            {selected && (
              <CombatActions
                key={selected.id}
                c={selected}
                all={order}
                picked={mine.ids}
                setPicked={(ids) => setTargets({ owner: selected.id, ids, area: null })}
                onAim={(a) => {
                  setSelectedId(a.casterId)
                  setAim(a)
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const current = (order: Combatant[], turnId: string | null) => order.find((c) => c.id === turnId) ?? order[0]

function Group({
  title,
  tone,
  list,
  turnId,
  selectedId,
  onSelect,
}: {
  title: string
  tone: 'pc' | 'creature'
  list: Combatant[]
  turnId: string | null
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  return (
    <section className="group" aria-label={title}>
      <div className={`group-head ${tone}`}>
        <h3>{title}</h3>
        <span>{list.length}</span>
      </div>
      <ol className="rows">
        {list.map((c) => (
          <Row key={c.id} c={c} current={c.id === turnId} selected={c.id === selectedId} onSelect={() => onSelect(c.id)} />
        ))}
      </ol>
    </section>
  )
}

function AddForm() {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<CombatantKind>('monster')
  const [init, setInit] = useState('')
  const [hp, setHp] = useState('')
  const [ac, setAc] = useState('')
  const [count, setCount] = useState('1')
  const nameRef = useRef<HTMLInputElement>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const preset = kind === 'pc' ? undefined : findMonsterPreset(name)
    useStore.getState().addCombatant(
      {
        name: name.trim(),
        kind,
        initiative: Number(init) || 0,
        maxHp: Math.max(1, Number(hp) || 1),
        ac: Number(ac) || 10,
        ...(preset && { initBonus: monsterInitBonus(preset), stats: monsterStats(preset) }),
      },
      Math.min(20, Math.max(1, Number(count) || 1)),
    )
    setName('')
    setInit('')
    nameRef.current?.focus()
  }

  return (
    <form className="add-form" onSubmit={submit}>
      <input
        ref={nameRef}
        className="grow"
        placeholder="Name (e.g. Goblin)"
        aria-label="Name"
        list="monster-presets"
        value={name}
        onChange={(e) => {
          const preset = findMonsterPreset(e.target.value)
          setName(preset?.name ?? e.target.value)
          if (preset) {
            setHp(String(preset.hp))
            setAc(String(preset.ac))
          }
        }}
      />
      <MonsterPresetList />
      <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value as CombatantKind)}>
        <option value="monster">Monster</option>
        <option value="npc">NPC</option>
        <option value="pc">PC</option>
      </select>
      <input className="num" type="number" placeholder="Init" aria-label="Initiative" value={init} onChange={(e) => setInit(e.target.value)} />
      <input className="num" type="number" min={1} placeholder="HP" aria-label="Hit points" value={hp} onChange={(e) => setHp(e.target.value)} />
      <input className="num" type="number" min={0} placeholder="AC" aria-label="Armor class" value={ac} onChange={(e) => setAc(e.target.value)} />
      <label className="inline">
        ×
        <input className="num" type="number" min={1} max={20} aria-label="How many" value={count} onChange={(e) => setCount(e.target.value)} />
      </label>
      <button className="btn" type="submit" disabled={!name.trim()}>
        Add
      </button>
    </form>
  )
}

function Row({ c, current, selected, onSelect }: { c: Combatant; current: boolean; selected: boolean; onSelect: () => void }) {
  const act = useStore.getState()
  const ref = useRef<HTMLLIElement>(null)
  const [amt, setAmt] = useState('')
  const [cond, setCond] = useState('')
  const [rounds, setRounds] = useState('')

  useEffect(() => {
    if (current) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [current])

  const amount = Math.floor(Number(amt))
  const apply = (fn: (id: string, n: number) => void) => {
    if (!(amount > 0)) return
    fn(c.id, amount)
    setAmt('')
  }

  const addCondition = () => {
    if (!cond.trim()) return
    act.addCondition(c.id, cond, Number(rounds) || null)
    setCond('')
    setRounds('')
  }

  const pct = c.maxHp > 0 ? Math.min(100, (c.hp / c.maxHp) * 100) : 0
  const tone = pct > 50 ? 'good' : pct > 25 ? 'warn' : 'bad'
  const downed = c.kind === 'pc' && c.hp <= 0

  return (
    <li ref={ref} className={`row ${c.kind} ${current ? 'current' : ''} ${selected ? 'selected' : ''} ${isDefeated(c) ? 'defeated' : ''}`} onClick={onSelect}>
      <div className="row-main">
        <NumField className="init" label="Initiative" value={c.initiative} onCommit={(v) => act.updateCombatant(c.id, { initiative: v })} />
        <div className="who">
          <TextField className="name" label="Name" value={c.name} onCommit={(v) => act.updateCombatant(c.id, { name: v || c.name })} />
          <span className={`badge ${c.kind}`}>{KIND_LABEL[c.kind]}</span>
          {downed && <span className="badge down">Down</span>}
          {isDefeated(c) && <span className="badge down">Defeated</span>}
        </div>
        <label className="stat">
          <span>AC</span>
          <NumField label="Armor class" min={0} value={c.ac} onCommit={(v) => act.updateCombatant(c.id, { ac: v })} />
        </label>
        <div className="hp">
          <div className="hp-nums">
            <NumField label="Current hit points" min={0} max={c.maxHp} value={c.hp} onCommit={(v) => act.updateCombatant(c.id, { hp: v })} />
            <span className="muted">/</span>
            <NumField label="Maximum hit points" min={1} value={c.maxHp} onCommit={(v) => act.updateCombatant(c.id, { maxHp: v, hp: Math.min(c.hp, v) })} />
            {c.tempHp > 0 && (
              <button className="temp" title="Temporary hit points — click to clear" onClick={() => act.updateCombatant(c.id, { tempHp: 0 })}>
                +{c.tempHp}
              </button>
            )}
          </div>
          <div className="hp-bar" aria-hidden="true">
            <div className={`hp-fill ${tone}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="apply">
          <input
            className="num"
            type="number"
            min={1}
            placeholder="0"
            aria-label={`Amount for ${c.name}`}
            title="Enter = damage, Shift+Enter = heal"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') apply(e.shiftKey ? act.heal : act.damage)
            }}
          />
          <button className="btn dmg" disabled={!(amount > 0)} onClick={() => apply(act.damage)}>
            Damage
          </button>
          <button className="btn heal" disabled={!(amount > 0)} onClick={() => apply(act.heal)}>
            Heal
          </button>
          <button className="btn" disabled={!(amount > 0)} onClick={() => apply(act.giveTempHp)} title="Set temporary hit points">
            Temp
          </button>
        </div>
        <button className="icon-btn" aria-label={`Remove ${c.name}`} title="Remove from combat" onClick={() => act.removeCombatant(c.id)}>
          ✕
        </button>
      </div>

      <div className="row-sub">
        <button
          className={`chip toggle ${c.concentrating ? 'on' : ''}`}
          aria-pressed={c.concentrating}
          title="Concentrating on a spell: damage will prompt a save"
          onClick={() => act.updateCombatant(c.id, { concentrating: !c.concentrating })}
        >
          Concentrating
        </button>
        {c.conditions.map((k) => (
          <span key={k.id} className="chip cond">
            {k.name}
            {k.roundsLeft !== null && <em>{k.roundsLeft}r</em>}
            <button aria-label={`Remove ${k.name}`} onClick={() => act.removeCondition(c.id, k.id)}>
              ✕
            </button>
          </span>
        ))}
        <span className="cond-add">
          <input
            list="conditions"
            placeholder="+ condition"
            aria-label={`Condition for ${c.name}`}
            value={cond}
            onChange={(e) => setCond(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addCondition()}
          />
          <input
            className="num"
            type="number"
            min={1}
            placeholder="rnds"
            aria-label="Duration in rounds (blank = until removed)"
            title="Duration in rounds (blank = until removed)"
            value={rounds}
            onChange={(e) => setRounds(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addCondition()}
          />
        </span>
        {downed && (
          <span className="saves">
            Death saves
            <Pips label="Successes" tone="good" total={3} filled={c.deathSaves.successes} onChange={(n) => act.updateCombatant(c.id, { deathSaves: { ...c.deathSaves, successes: n } })} />
            <Pips label="Failures" tone="bad" total={3} filled={c.deathSaves.failures} onChange={(n) => act.updateCombatant(c.id, { deathSaves: { ...c.deathSaves, failures: n } })} />
          </span>
        )}
        <TextField className="note grow" label="Notes" placeholder="Notes…" value={c.notes} onCommit={(v) => act.updateCombatant(c.id, { notes: v })} />
      </div>
    </li>
  )
}

export function ConditionList() {
  return (
    <datalist id="conditions">
      {CONDITIONS.map((n) => (
        <option key={n} value={n} />
      ))}
    </datalist>
  )
}
