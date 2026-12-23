import { Fragment } from 'react'
import { newId } from '../domain/combat'
import { findMonsterPreset, MONSTER_PRESETS, monsterInitBonus, monsterStats } from '../domain/monsters'
import type { Encounter, EncounterMonster } from '../domain/types'
import { useStore } from '../store'
import { NumField } from './fields'

export function EncountersTab({ onSent }: { onSent: () => void }) {
  const encounters = useStore((s) => s.encounters)
  const act = useStore.getState()

  return (
    <div className="page">
      <div className="toolbar">
        <h2>Encounters</h2>
        <span className="spacer" />
        <button className="btn primary" onClick={act.addEncounter}>
          New encounter
        </button>
      </div>
      {encounters.length === 0 ? (
        <p className="empty">
          Prepare fights ahead of the session, then drop them into combat with one click.
        </p>
      ) : (
        <div className="cards wide">
          {encounters.map((e) => (
            <EncounterCard key={e.id} enc={e} onSent={onSent} />
          ))}
        </div>
      )}
      <MonsterPresetList />
      <p className="muted" style={{ fontSize: '0.85em' }}>
        Monster presets: SRD 5.1 by Wizards of the Coast, CC-BY-4.0.
      </p>
    </div>
  )
}

/** Suggestions for any input with list="monster-presets". */
export function MonsterPresetList() {
  return (
    <datalist id="monster-presets">
      {MONSTER_PRESETS.map((p) => (
        <option key={p.name} value={p.name}>{`CR ${p.cr}`}</option>
      ))}
    </datalist>
  )
}

function EncounterCard({ enc, onSent }: { enc: Encounter; onSent: () => void }) {
  const act = useStore.getState()
  const setMonsters = (monsters: EncounterMonster[]) => act.updateEncounter(enc.id, { monsters })
  const setMonster = (id: string, patch: Partial<EncounterMonster>) =>
    setMonsters(enc.monsters.map((m) => (m.id === id ? { ...m, ...patch } : m)))
  const total = enc.monsters.reduce((n, m) => n + m.count, 0)

  return (
    <section className="card encounter">
      <div className="card-head">
        <input className="name" aria-label="Encounter name" value={enc.name} onChange={(e) => act.updateEncounter(enc.id, { name: e.target.value })} />
        <button
          className="btn primary"
          disabled={total === 0}
          onClick={() => {
            act.loadEncounter(enc.id)
            onSent()
          }}
        >
          Send to combat
        </button>
        <button
          className="icon-btn"
          aria-label={`Delete ${enc.name}`}
          title="Delete encounter"
          onClick={() => confirm(`Delete "${enc.name}"?`) && act.removeEncounter(enc.id)}
        >
          ✕
        </button>
      </div>

      {enc.monsters.length > 0 && (
        <table className="grid">
          <thead>
            <tr>
              <th>Monster</th>
              <th>Count</th>
              <th>HP</th>
              <th>AC</th>
              <th title="Initiative bonus">Init</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {enc.monsters.map((m) => (
              <Fragment key={m.id}>
              <tr>
                <td className="grow">
                  <input
                    placeholder="Name or preset"
                    aria-label="Monster name"
                    list="monster-presets"
                    value={m.name}
                    onChange={(e) => {
                      const p = findMonsterPreset(e.target.value)
                      // Picking a preset fills in its numbers and stat block; any of them can still be edited.
                      setMonster(m.id, p ? { name: p.name, maxHp: p.hp, ac: p.ac, initBonus: monsterInitBonus(p), stats: monsterStats(p) } : { name: e.target.value })
                    }}
                  />
                </td>
                <td>
                  <NumField label="Count" min={1} max={20} value={m.count} onCommit={(v) => setMonster(m.id, { count: v })} />
                </td>
                <td>
                  <NumField label="Hit points" min={1} value={m.maxHp} onCommit={(v) => setMonster(m.id, { maxHp: v })} />
                </td>
                <td>
                  <NumField label="Armor class" min={0} value={m.ac} onCommit={(v) => setMonster(m.id, { ac: v })} />
                </td>
                <td>
                  <NumField label="Initiative bonus" value={m.initBonus} onCommit={(v) => setMonster(m.id, { initBonus: v })} />
                </td>
                <td>
                  <button className="icon-btn" aria-label={`Remove ${m.name || 'monster'}`} onClick={() => setMonsters(enc.monsters.filter((x) => x.id !== m.id))}>
                    ✕
                  </button>
                </td>
              </tr>
              <tr className="stats-row">
                <td colSpan={6}>
                  <textarea
                    className="auto-notes compact"
                    placeholder="Stats: scores, attacks, abilities…"
                    aria-label={`Stats for ${m.name || 'monster'}`}
                    value={m.stats ?? ''}
                    onChange={(e) => setMonster(m.id, { stats: e.target.value })}
                  />
                </td>
              </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
      <button
        className="btn"
        onClick={() => setMonsters([...enc.monsters, { id: newId(), name: '', count: 1, maxHp: 10, ac: 12, initBonus: 0 }])}
      >
        Add monster
      </button>
      <textarea className="auto-notes" placeholder="Notes: tactics, terrain, treasure…" aria-label="Encounter notes" value={enc.notes} onChange={(e) => act.updateEncounter(enc.id, { notes: e.target.value })} />
    </section>
  )
}
