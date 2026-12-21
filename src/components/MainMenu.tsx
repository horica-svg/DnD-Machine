import { useState, type FormEvent, type ReactNode } from 'react'
import { pickJsonFile } from '../files'
import { hasContent, useStore } from '../store'

type Screen = 'home' | 'new' | 'continue'

export function MainMenu({ onStart }: { onStart: (isNew: boolean) => void }) {
  const [screen, setScreen] = useState<Screen>('home')
  const back = (
    <button type="button" className="btn" onClick={() => setScreen('home')}>
      Back
    </button>
  )

  return (
    <div className="menu">
      <h1>DnD Machine</h1>
      {screen === 'home' && (
        <div className="menu-actions">
          <button className="btn primary big" onClick={() => setScreen('new')}>
            Start a new adventure
          </button>
          <button className="btn big" onClick={() => setScreen('continue')}>
            Continue adventure
          </button>
        </div>
      )}
      {screen === 'new' && <NewAdventure onStart={() => onStart(true)} back={back} />}
      {screen === 'continue' && <Continue onStart={() => onStart(false)} back={back} />}
    </div>
  )
}

function NewAdventure({ onStart, back }: { onStart: () => void; back: ReactNode }) {
  const [setup, setSetup] = useState({ title: '', premise: '', players: 4, level: 1, firstScene: '' })
  const set = (patch: Partial<typeof setup>) => setSetup({ ...setup, ...patch })

  const start = (e: FormEvent) => {
    e.preventDefault()
    useStore.getState().newAdventure(setup)
    onStart()
  }

  return (
    <form className="menu-card" onSubmit={start}>
      <h2>Start a new adventure</h2>
      <label>
        Adventure title
        <input required autoFocus value={setup.title} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <label>
        Premise or hook
        <textarea
          rows={4}
          placeholder="What is the story, and what pulls the party in?"
          value={setup.premise}
          onChange={(e) => set({ premise: e.target.value })}
        />
      </label>
      <div className="menu-row">
        <label>
          Number of players
          <input type="number" required min={0} max={10} value={setup.players} onChange={(e) => set({ players: e.target.valueAsNumber || 0 })} />
        </label>
        <label>
          Starting level
          <input type="number" required min={1} max={20} value={setup.level} onChange={(e) => set({ level: e.target.valueAsNumber || 1 })} />
        </label>
      </div>
      <label>
        Title of the first scene
        <input placeholder="Opening scene" value={setup.firstScene} onChange={(e) => set({ firstScene: e.target.value })} />
      </label>
      <p className="muted">Names, classes and stats are filled in on the Party tab.</p>
      <div className="menu-row">
        <button className="btn primary big">Create adventure</button>
        {back}
      </div>
    </form>
  )
}

function Continue({ onStart, back }: { onStart: () => void; back: ReactNode }) {
  const open = useStore((s) => (hasContent(s) ? s.title || 'Untitled adventure' : ''))
  const scenes = useStore((s) => s.scenes)
  const activeId = useStore((s) => s.activeSceneId)
  const saved = useStore((s) => s.saved)
  const [error, setError] = useState('')
  const active = scenes.find((x) => x.id === activeId) ?? scenes[0]
  const done = scenes.filter((x) => x.done).length
  const act = useStore.getState()

  const loadFile = async () => {
    const text = await pickJsonFile()
    if (text === null) return
    const err = useStore.getState().importData(text)
    if (err) setError(err)
    else onStart()
  }

  return (
    <div className="menu-card">
      <h2>Continue adventure</h2>
      {open && (
        <>
          <p>
            <strong>{open}</strong>
            {active && `: at ${active.title || 'an untitled scene'} (${done} of ${scenes.length} scenes done)`}
          </p>
          <button className="btn primary big" onClick={onStart}>
            Resume from last save
          </button>
        </>
      )}
      {saved.length > 0 && (
        <ul className="saved-list">
          {saved.map(({ id, savedAt, data }) => {
            const name = data.title || 'Untitled adventure'
            return (
              <li key={id} className="menu-row">
                <span className="grow">
                  {name} <span className="muted">· saved {new Date(savedAt).toLocaleDateString()}</span>
                </span>
                <button
                  className="btn"
                  aria-label={`Open ${name}`}
                  onClick={() => {
                    act.openAdventure(id)
                    onStart()
                  }}
                >
                  Open
                </button>
                <button
                  className="icon-btn"
                  aria-label={`Delete ${name}`}
                  title="Delete adventure"
                  onClick={() => confirm(`Delete "${name}" for good?`) && act.deleteAdventure(id)}
                >
                  ✕
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {!open && saved.length === 0 && <p className="muted">Nothing saved on this PC yet.</p>}
      <p className="muted">Or load a session file you exported earlier:</p>
      <button className="btn" onClick={loadFile}>
        Load session file…
      </button>
      {error && <p className="error">{error}</p>}
      <div className="menu-back">{back}</div>
    </div>
  )
}
