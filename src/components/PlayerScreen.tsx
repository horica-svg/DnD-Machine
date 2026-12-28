import { useEffect } from 'react'
import { sortCombatants } from '../domain/combat'
import type { Combatant } from '../domain/types'
import { useStore } from '../store'
import { GridBoard } from './CombatGrid'

/** What players may know about a creature's health without seeing numbers. */
const healthWord = (c: Combatant) => {
  if (c.hp <= 0) return c.kind === 'pc' ? 'Down' : 'Defeated'
  if (c.hp >= c.maxHp) return 'Unhurt'
  return c.hp * 2 <= c.maxHp ? 'Bloodied' : 'Hurt'
}

/**
 * The players' view: turn order and the battle grid, kept in sync with the DM's window.
 * Hidden creatures are left out; monsters show a health word instead of hit points.
 */
export function PlayerScreen() {
  const combat = useStore((s) => s.combat)
  const title = useStore((s) => s.title)

  // The DM's window saves every change to localStorage; reload it here when it changes.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'dndmachine-session') void useStore.persist.rehydrate()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const order = sortCombatants(combat.combatants).filter((c) => !c.hidden)
  const current = order.find((c) => c.id === combat.turnId)

  return (
    <div className="player-screen">
      <header className="player-head">
        <h1>{title || 'DnD Machine'}</h1>
        <span className="round-label">{combat.active ? `Round ${combat.round}` : 'Between fights'}</span>
        {current && (
          <span className="player-turn">
            Turn: <strong>{current.name}</strong>
          </span>
        )}
      </header>
      <div className="player-body">
        <ol className="player-order">
          {order.map((c) => (
            <li key={c.id} className={`${c.kind} ${c.id === combat.turnId ? 'current' : ''} ${c.hp <= 0 ? 'down' : ''}`}>
              <span className="player-init">{c.initiative}</span>
              <span className="grow">{c.name}</span>
              <span className="muted">{c.kind === 'pc' ? `${c.hp}/${c.maxHp} HP` : healthWord(c)}</span>
              {c.conditions.length > 0 && <span className="player-conds">{c.conditions.map((k) => k.name).join(', ')}</span>}
            </li>
          ))}
          {order.length === 0 && <li className="muted">No fight yet.</li>}
        </ol>
        <div className="battle-grid">
          <GridBoard list={order} terrain={combat.terrain} turnId={combat.turnId} />
        </div>
      </div>
    </div>
  )
}
