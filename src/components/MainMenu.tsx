import { useState, type ReactNode } from 'react'
import { ADVENTURE_PROMPT } from '../domain/adventurePrompt'
import { parseAdventure } from '../domain/story'
import { pickJsonFile } from '../files'
import { useStore } from '../store'

type Screen = 'home' | 'new' | 'continue'

export function MainMenu({ onStart }: { onStart: () => void }) {
  const [screen, setScreen] = useState<Screen>('home')
  const hasSave = useStore(
    (s) => s.scenes.length > 0 || s.party.length > 0 || s.encounters.length > 0 || s.npcs.length > 0 || s.notes.trim() !== '',
  )
  const back = (
    <button className="btn" onClick={() => setScreen('home')}>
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
      {screen === 'new' && <NewAdventure hasSave={hasSave} onStart={onStart} back={back} />}
      {screen === 'continue' && <Continue hasSave={hasSave} onStart={onStart} back={back} />}
    </div>
  )
}

function Continue({ hasSave, onStart, back }: { hasSave: boolean; onStart: () => void; back: ReactNode }) {
  const scenes = useStore((s) => s.scenes)
  const activeId = useStore((s) => s.activeSceneId)
  const party = useStore((s) => s.party.length)
  const [error, setError] = useState('')
  const active = scenes.find((x) => x.id === activeId) ?? scenes.find((x) => !x.done) ?? scenes[0]
  const done = scenes.filter((x) => x.done).length

  const loadFile = async () => {
    const text = await pickJsonFile()
    if (text === null) return
    if (hasSave && !confirm('Loading a file replaces the adventure saved in this app. Continue?')) return
    const err = useStore.getState().importData(text)
    if (err) setError(err)
    else onStart()
  }

  return (
    <div className="menu-card">
      <h2>Continue adventure</h2>
      {hasSave ? (
        <>
          <p>
            Your last session is saved automatically.
            {scenes.length > 0 && active && (
              <>
                {' '}
                You were at <strong>{active.title || 'an untitled scene'}</strong> ({done} of {scenes.length} scenes done).
              </>
            )}
            {party > 0 && ` Party of ${party}.`}
          </p>
          <button className="btn primary big" onClick={onStart}>
            Resume from last save
          </button>
        </>
      ) : (
        <p className="muted">Nothing saved on this PC yet.</p>
      )}
      <p className="muted">Or load a session file you exported earlier:</p>
      <button className="btn" onClick={loadFile}>
        Load session file…
      </button>
      {error && <p className="error">{error}</p>}
      <div className="menu-back">{back}</div>
    </div>
  )
}

function NewAdventure({ hasSave, onStart, back }: { hasSave: boolean; onStart: () => void; back: ReactNode }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const confirmReplace = () =>
    !hasSave ||
    confirm('Starting a new adventure replaces the one saved in this app. Export it first if you want to keep it. Continue?')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ADVENTURE_PROMPT)
      setCopied(true)
    } catch {
      setError('Could not copy. Allow clipboard access and try again.')
    }
  }

  const choose = async () => {
    const text = await pickJsonFile()
    if (text === null) return
    const pack = parseAdventure(text)
    if (typeof pack === 'string') return setError(pack)
    if (!confirmReplace()) return
    const act = useStore.getState()
    act.resetSession()
    act.importAdventure(text)
    onStart()
  }

  const startEmpty = () => {
    if (!confirmReplace()) return
    useStore.getState().resetSession()
    onStart()
  }

  return (
    <div className="menu-card">
      <h2>Start a new adventure</h2>
      <p>
        The app loads adventures from a small JSON file. You don't write it yourself: an AI assistant (Claude, ChatGPT, …)
        makes it from your adventure.
      </p>
      <ol className="steps">
        <li>
          Click{' '}
          <button className="btn" onClick={copy}>
            {copied ? 'Copied ✓' : 'Copy the instructions'}
          </button>
        </li>
        <li>
          Open your AI assistant and paste. Right after the instructions, paste your adventure (text copied from the PDF, or
          your own notes). For a long book, do a few chapters at a time.
        </li>
        <li>
          Save the reply as a file ending in <code>.json</code> (for example <code>my-adventure.json</code>). Make sure it is
          only JSON, with no text around it.
        </li>
        <li>
          <button className="btn primary" onClick={choose}>
            Choose the adventure file…
          </button>
        </li>
      </ol>
      <p className="muted">The file is for your own use. Only import adventures you own or wrote.</p>
      {error && <p className="error">{error}</p>}
      <p>
        No adventure yet?{' '}
        <button className="link" onClick={startEmpty}>
          Start empty
        </button>{' '}
        and build scenes by hand in the Story tab.
      </p>
      <div className="menu-back">{back}</div>
    </div>
  )
}
