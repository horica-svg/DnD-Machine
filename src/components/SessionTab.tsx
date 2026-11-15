import { useStore } from '../store'
import { NumField } from './fields'

export function SessionTab() {
  const notes = useStore((s) => s.notes)
  const npcs = useStore((s) => s.npcs)
  const loot = useStore((s) => s.loot)
  const act = useStore.getState()

  return (
    <div className="page session">
      <section className="card">
        <div className="card-head">
          <h2>Session notes</h2>
        </div>
        <textarea
          className="scratch"
          placeholder="Plot beats, things to remember, what the players promised the innkeeper…"
          aria-label="Session notes"
          value={notes}
          onChange={(e) => act.setNotes(e.target.value)}
        />
      </section>

      <section className="card">
        <div className="card-head">
          <h2>NPCs</h2>
          <span className="spacer" />
          <button className="btn" onClick={act.addNpc}>
            Add NPC
          </button>
        </div>
        {npcs.length === 0 ? (
          <p className="empty">Names, voices and secrets of the people your party meets.</p>
        ) : (
          <table className="grid npcs">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Notes</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {npcs.map((n) => (
                <tr key={n.id}>
                  <td className="npc-name">
                    <input placeholder="Name" aria-label="NPC name" value={n.name} onChange={(e) => act.updateNpc(n.id, { name: e.target.value })} />
                  </td>
                  <td className="npc-role">
                    <textarea
                      className="auto-line"
                      rows={1}
                      placeholder="Blacksmith, villain…"
                      aria-label="Role"
                      value={n.role}
                      onChange={(e) => act.updateNpc(n.id, { role: e.target.value.replace(/\n/g, ' ') })}
                      onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                    />
                  </td>
                  <td className="grow">
                    <textarea className="auto-notes compact" placeholder="Voice, motive, secret…" aria-label="NPC notes" value={n.notes} onChange={(e) => act.updateNpc(n.id, { notes: e.target.value })} />
                  </td>
                  <td>
                    <button className="icon-btn" aria-label={`Remove ${n.name || 'NPC'}`} onClick={() => act.removeNpc(n.id)}>
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Loot</h2>
          <span className="spacer" />
          <button className="btn" onClick={act.addLoot}>
            Add item
          </button>
        </div>
        {loot.length === 0 ? (
          <p className="empty">Track treasure and who is carrying it.</p>
        ) : (
          <table className="grid">
            <thead>
              <tr>
                <th>Item</th>
                <th>Qty</th>
                <th>Held by</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {loot.map((l) => (
                <tr key={l.id}>
                  <td className="grow">
                    <input placeholder="Item" aria-label="Item" value={l.name} onChange={(e) => act.updateLoot(l.id, { name: e.target.value })} />
                  </td>
                  <td>
                    <NumField label="Quantity" min={0} value={l.qty} onCommit={(v) => act.updateLoot(l.id, { qty: v })} />
                  </td>
                  <td>
                    <input placeholder="Party" aria-label="Held by" value={l.holder} onChange={(e) => act.updateLoot(l.id, { holder: e.target.value })} />
                  </td>
                  <td>
                    <button className="icon-btn" aria-label={`Remove ${l.name || 'item'}`} onClick={() => act.removeLoot(l.id)}>
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
