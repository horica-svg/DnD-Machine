import { useState } from 'react'
import { ABILITIES, SKILLS, fmtMod } from '../domain/characters'
import { newId } from '../domain/combat'
import { describeCheck, type CheckResult } from '../domain/story'
import type { AbilityKey, Id, Scene, SceneCheck, SceneRoll, SkillKey } from '../domain/types'
import { pickJsonFile, saveJsonFile } from '../files'
import { useStore } from '../store'
import { NumField } from './fields'

export function StoryTab({ onFight }: { onFight: () => void }) {
  const scenes = useStore((s) => s.scenes)
  const activeId = useStore((s) => s.activeSceneId)
  const act = useStore.getState()
  const [status, setStatus] = useState('')
  const active = scenes.find((s) => s.id === activeId) ?? scenes[0]
  const doneCount = scenes.filter((s) => s.done).length

  const importAdventure = async () => {
    const text = await pickJsonFile()
    if (text === null) return
    const result = act.importAdventure(text)
    if ('error' in result) alert(result.error)
    else setStatus(result.summary)
  }

  const exportAdventure = () => {
    const name = prompt('Name of this adventure', 'My adventure')?.trim()
    if (!name) return
    const file = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'adventure'}.adventure.json`
    saveJsonFile(file, 'DnD Machine adventure', act.exportAdventure(name)).catch((e) =>
      alert(`Could not save the file: ${(e as Error).message}`),
    )
  }

  return (
    <div className="page">
      <div className="toolbar">
        <h2>Story</h2>
        {scenes.length > 0 && (
          <span className="muted">
            {doneCount} of {scenes.length} scenes done
          </span>
        )}
        <span className="spacer" />
        <button className="btn" onClick={importAdventure} title="Add an adventure file to this session. Nothing is replaced.">
          Import adventure
        </button>
        <button className="btn" disabled={scenes.length === 0} onClick={exportAdventure} title="Save the scenes with their fights, NPCs and loot">
          Export adventure
        </button>
        <button className="btn primary" onClick={act.addScene}>
          Add scene
        </button>
      </div>
      {status && (
        <p className="muted" role="status">
          {status}
        </p>
      )}
      {!active ? (
        <p className="empty">
          No scenes yet. Import an adventure file, or add scenes to lay out your own story step by step.
        </p>
      ) : (
        <div className="story-layout">
          <nav aria-label="Scenes">
            <ol className="scene-list">
              {scenes.map((s) => (
                <li key={s.id} className={s.id === active.id ? 'active' : ''}>
                  <input
                    type="checkbox"
                    aria-label={`${s.title || 'Untitled scene'} done`}
                    checked={s.done}
                    onChange={(e) => act.updateScene(s.id, { done: e.target.checked })}
                  />
                  <button
                    className={`scene-link ${s.done ? 'done' : ''}`}
                    aria-current={s.id === active.id ? 'true' : undefined}
                    onClick={() => act.setActiveScene(s.id)}
                  >
                    {s.title || 'Untitled scene'}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <SceneCard key={active.id} scene={active} onFight={onFight} />
        </div>
      )}
    </div>
  )
}

function SceneCard({ scene, onFight }: { scene: Scene; onFight: () => void }) {
  const [editing, setEditing] = useState(false)
  return (
    <section className="card scene">
      <div className="card-head">
        <h3 className="scene-title">{scene.title || 'Untitled scene'}</h3>
        {scene.pdfRef && <span className="muted">{scene.pdfRef}</span>}
        <span className="spacer" />
        <button className="btn" aria-pressed={editing} onClick={() => setEditing(!editing)}>
          {editing ? 'Done editing' : 'Edit scene'}
        </button>
      </div>
      {editing ? <SceneEditor scene={scene} /> : <SceneView scene={scene} onFight={onFight} />}
    </section>
  )
}

function SceneView({ scene, onFight }: { scene: Scene; onFight: () => void }) {
  const scenes = useStore((s) => s.scenes)
  const encounters = useStore((s) => s.encounters)
  const npcs = useStore((s) => s.npcs)
  const loot = useStore((s) => s.loot)
  const partySize = useStore((s) => s.party.length)
  const act = useStore.getState()
  const [results, setResults] = useState<Record<Id, CheckResult[]>>({})
  const [damage, setDamage] = useState<Record<Id, string>>({})

  const encounter = encounters.find((e) => e.id === scene.encounterId)
  const sceneNpcs = npcs.filter((n) => scene.npcIds.includes(n.id))
  const sceneLoot = loot.filter((l) => scene.lootIds.includes(l.id))
  const next = scenes[scenes.findIndex((s) => s.id === scene.id) + 1]

  const rollDamage = (c: SceneCheck) => {
    const error = act.rollDice(c.damage)
    if (error) return setDamage({ ...damage, [c.id]: error })
    const r = useStore.getState().rolls[0]
    const text = `${r.total} damage (${r.detail}), ${Math.floor(r.total / 2)} if halved`
    setDamage({ ...damage, [c.id]: text })
    act.addLog(`${scene.title}: ${c.label || 'damage'}: ${text}`)
  }

  return (
    <>
      {scene.dmNotes && <p className="scene-notes">{scene.dmNotes}</p>}

      {scene.checks.length > 0 && (
        <div className="scene-part">
          <h4>Checks</h4>
          <ul className="scene-checks">
            {scene.checks.map((c) => (
              <li key={c.id}>
                <div>
                  <strong>{describeCheck(c) || c.label}</strong>
                  {describeCheck(c) && c.label && <span> · {c.label}</span>}
                </div>
                {c.note && <div className="muted">{c.note}</div>}
                <div className="scene-actions">
                  {c.roll && (
                    <button
                      className="btn"
                      disabled={partySize === 0}
                      title={partySize === 0 ? 'Add characters on the Party tab first' : 'Rolls once for each character'}
                      onClick={() => setResults({ ...results, [c.id]: act.rollSceneCheck(scene.id, c.id) })}
                    >
                      Roll for party
                    </button>
                  )}
                  {c.damage && (
                    <button className="btn" onClick={() => rollDamage(c)}>
                      Roll {c.damage} damage
                    </button>
                  )}
                </div>
                {results[c.id] && (
                  <ul className="check-results" aria-label={`Results for ${describeCheck(c)}`}>
                    {results[c.id].map((r) => (
                      <li key={r.pcId} className={r.pass ? 'pass' : 'fail'}>
                        <span>{r.name}</span>
                        <span>
                          {r.total} <span className="muted">({r.die} {fmtMod(r.bonus)})</span>
                        </span>
                        <span className="verdict">{r.pass ? 'Succeeds' : 'Fails'}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {damage[c.id] && <div role="status">{damage[c.id]}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {scene.encounterId && (
        <div className="scene-part">
          <h4>Fight</h4>
          {encounter ? (
            <>
              <div>
                <strong>{encounter.name}</strong>
                <span className="muted">
                  {' · '}
                  {encounter.monsters.map((m) => `${m.count} × ${m.name} (HP ${m.maxHp}, AC ${m.ac})`).join(', ') || 'no monsters yet'}
                </span>
              </div>
              {encounter.notes && <p className="scene-notes">{encounter.notes}</p>}
              <div className="scene-actions">
                <button
                  className="btn primary"
                  disabled={encounter.monsters.length === 0}
                  onClick={() => {
                    // Sending a fight adds to whatever is already in combat, so warn before doubling up.
                    const inCombat = useStore.getState().combat.combatants.filter((c) => c.kind !== 'pc').length
                    if (inCombat > 0 && !confirm(`Combat already has ${inCombat} monsters or NPCs. Add this fight on top of them?`)) return
                    act.loadEncounter(encounter.id)
                    onFight()
                  }}
                >
                  Start this fight
                </button>
              </div>
            </>
          ) : (
            <p className="muted">The fight linked to this scene was deleted. Edit the scene to pick another.</p>
          )}
        </div>
      )}

      {sceneNpcs.length > 0 && (
        <div className="scene-part">
          <h4>NPCs</h4>
          <ul className="scene-rows">
            {sceneNpcs.map((n) => (
              <li key={n.id}>
                <div>
                  <strong>{n.name}</strong>
                  {n.role && <span className="muted"> · {n.role}</span>}
                </div>
                {n.notes && <div className="scene-notes">{n.notes}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {sceneLoot.length > 0 && (
        <div className="scene-part">
          <h4>Loot</h4>
          <ul className="scene-rows">
            {sceneLoot.map((l) => (
              <li key={l.id} className="loot-row">
                <span>
                  {l.qty > 1 && `${l.qty} × `}
                  {l.name}
                </span>
                {l.holder === 'Party' ? (
                  <span className="muted">Held by the party</span>
                ) : (
                  <>
                    <span className="muted">{l.holder}</span>
                    <button className="btn" onClick={() => act.updateLoot(l.id, { holder: 'Party' })}>
                      Give to party
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="scene-actions scene-foot">
        {scene.done ? (
          <button className="btn" onClick={() => act.updateScene(scene.id, { done: false })}>
            Reopen scene
          </button>
        ) : (
          <button
            className="btn primary"
            onClick={() => {
              act.updateScene(scene.id, { done: true })
              if (next) act.setActiveScene(next.id)
            }}
          >
            {next ? 'Mark done and go to next scene' : 'Mark done'}
          </button>
        )}
      </div>
    </>
  )
}

const rollValue = (roll: SceneRoll | null) =>
  !roll ? '' : roll.kind === 'skill' ? `skill:${roll.skill}` : `${roll.kind}:${roll.ability}`

const parseRoll = (value: string): SceneRoll | null => {
  const [kind, key] = value.split(':')
  if (kind === 'skill') return { kind, skill: key as SkillKey }
  if (kind === 'save' || kind === 'ability') return { kind, ability: key as AbilityKey }
  return null
}

function SceneEditor({ scene }: { scene: Scene }) {
  const encounters = useStore((s) => s.encounters)
  const npcs = useStore((s) => s.npcs)
  const loot = useStore((s) => s.loot)
  const act = useStore.getState()
  const set = (patch: Partial<Scene>) => act.updateScene(scene.id, patch)
  const setCheck = (id: Id, patch: Partial<SceneCheck>) =>
    set({ checks: scene.checks.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
  const toggle = (list: Id[], id: Id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  return (
    <div className="scene-edit">
      <div className="card-line">
        <input placeholder="Scene title" aria-label="Scene title" value={scene.title} onChange={(e) => set({ title: e.target.value })} />
        <input
          placeholder="Book reference, e.g. p.2"
          aria-label="Book reference"
          value={scene.pdfRef}
          onChange={(e) => set({ pdfRef: e.target.value })}
        />
      </div>
      <textarea
        className="auto-notes"
        placeholder="DM notes: what is here, what happens, what the players can find out…"
        aria-label="DM notes"
        value={scene.dmNotes}
        onChange={(e) => set({ dmNotes: e.target.value })}
      />

      <div className="scene-part">
        <h4>Checks</h4>
        {scene.checks.map((c) => (
          <div key={c.id} className="check-edit">
            <input placeholder="What it is for" aria-label="Check purpose" value={c.label} onChange={(e) => setCheck(c.id, { label: e.target.value })} />
            <label className="stat">
              <span>DC</span>
              <NumField label="Difficulty class (0 = none)" min={0} max={40} value={c.dc} onCommit={(v) => setCheck(c.id, { dc: v })} />
            </label>
            <select aria-label="What to roll" value={rollValue(c.roll)} onChange={(e) => setCheck(c.id, { roll: parseRoll(e.target.value) })}>
              <option value="">No roll (DM decides)</option>
              <optgroup label="Skills">
                {SKILLS.map((s) => (
                  <option key={s.key} value={`skill:${s.key}`}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Saving throws">
                {ABILITIES.map((a) => (
                  <option key={a.key} value={`save:${a.key}`}>
                    {a.name} save
                  </option>
                ))}
              </optgroup>
              <optgroup label="Ability checks">
                {ABILITIES.map((a) => (
                  <option key={a.key} value={`ability:${a.key}`}>
                    {a.name} check
                  </option>
                ))}
              </optgroup>
            </select>
            <input
              className="check-damage"
              placeholder="Damage, e.g. 1d10"
              aria-label="Damage dice"
              value={c.damage}
              onChange={(e) => setCheck(c.id, { damage: e.target.value })}
            />
            <input placeholder="Note: what success or failure means" aria-label="Check note" value={c.note} onChange={(e) => setCheck(c.id, { note: e.target.value })} />
            <button className="icon-btn" aria-label="Remove check" title="Remove check" onClick={() => set({ checks: scene.checks.filter((x) => x.id !== c.id) })}>
              ✕
            </button>
          </div>
        ))}
        <button
          className="btn"
          onClick={() => set({ checks: [...scene.checks, { id: newId(), label: '', dc: 10, roll: null, damage: '', note: '' }] })}
        >
          Add check
        </button>
      </div>

      <div className="scene-part">
        <h4>Fight</h4>
        <select aria-label="Fight for this scene" value={scene.encounterId} onChange={(e) => set({ encounterId: e.target.value })}>
          <option value="">No fight</option>
          {encounters.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        {encounters.length === 0 && <span className="muted"> Prepare fights on the Encounters tab.</span>}
      </div>

      <div className="scene-part">
        <h4>NPCs in this scene</h4>
        {npcs.length === 0 ? (
          <span className="muted">Add NPCs on the Session tab.</span>
        ) : (
          <div className="pick-list">
            {npcs.map((n) => (
              <label key={n.id}>
                <input type="checkbox" checked={scene.npcIds.includes(n.id)} onChange={() => set({ npcIds: toggle(scene.npcIds, n.id) })} />
                {n.name || 'Unnamed NPC'}
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="scene-part">
        <h4>Loot in this scene</h4>
        {loot.length === 0 ? (
          <span className="muted">Add loot on the Session tab.</span>
        ) : (
          <div className="pick-list">
            {loot.map((l) => (
              <label key={l.id}>
                <input type="checkbox" checked={scene.lootIds.includes(l.id)} onChange={() => set({ lootIds: toggle(scene.lootIds, l.id) })} />
                {l.name || 'Unnamed item'}
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="scene-actions scene-foot">
        <button className="btn" onClick={() => act.moveScene(scene.id, -1)}>
          Move up
        </button>
        <button className="btn" onClick={() => act.moveScene(scene.id, 1)}>
          Move down
        </button>
        <span className="spacer" />
        <button className="btn" onClick={() => confirm(`Delete "${scene.title || 'this scene'}"?`) && act.removeScene(scene.id)}>
          Delete scene
        </button>
      </div>
    </div>
  )
}
