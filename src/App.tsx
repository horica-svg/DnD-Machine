import { useCallback, useEffect, useState } from 'react'
import { AppearancePanel } from './components/AppearancePanel'
import { CombatTab, ConditionList } from './components/CombatTab'
import { MainMenu } from './components/MainMenu'
import { MapTab, type MapView } from './components/MapTab'
import { EncountersTab } from './components/EncountersTab'
import { PartyTab } from './components/PartyTab'
import { SessionTab } from './components/SessionTab'
import { Sidebar } from './components/Sidebar'
import { StoryTab } from './components/StoryTab'
import { pickJsonFile, saveJsonFile } from './files'
import { useStore } from './store'

const TABS = ['Combat', 'Party', 'Encounters', 'Story', 'Map', 'Session'] as const
type Tab = (typeof TABS)[number]

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)

export default function App() {
  const [inMenu, setInMenu] = useState(true)
  const [tab, setTab] = useState<Tab>('Combat')
  const [mapView, setMapView] = useState<MapView>({ editing: true, openId: '', floorId: '', selectedId: '' })
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const closeAppearance = useCallback(() => setAppearanceOpen(false), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || tab !== 'Combat') return
      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        useStore.getState().nextTurn()
      } else if (e.key.toLowerCase() === 'z' && e.ctrlKey) {
        e.preventDefault()
        useStore.getState().undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tab])

  const exportSession = () => {
    const date = new Date().toISOString().slice(0, 10)
    saveJsonFile(`dnd-session-${date}.json`, 'DnD Machine session', useStore.getState().exportData()).catch(
      (e) => alert(`Could not save the file: ${(e as Error).message}`),
    )
  }

  const importSession = async () => {
    const text = await pickJsonFile()
    if (text === null) return
    const error = useStore.getState().importData(text)
    if (error) alert(error)
  }

  if (inMenu) {
    return (
      <MainMenu
        onStart={(isNew) => {
          setTab(isNew ? 'Story' : 'Combat')
          setInMenu(false)
        }}
      />
    )
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1 title="Back to the main menu" style={{ cursor: 'pointer' }} onClick={() => setInMenu(true)}>
          DnD Machine
        </h1>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <button key={t} className={t === tab ? 'active' : ''} aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </nav>
        <span className="spacer" />
        <button className="btn" onClick={exportSession} title="Save the whole session to a file">
          Export
        </button>
        <button className="btn" onClick={importSession} title="Load a session file">
          Import
        </button>
        <button
          className={`btn ${appearanceOpen ? 'primary' : ''}`}
          aria-expanded={appearanceOpen}
          onClick={() => setAppearanceOpen(!appearanceOpen)}
          title="Fonts, colors and size"
        >
          Appearance
        </button>
      </header>
      <main className="main">
        {tab === 'Combat' && <CombatTab />}
        {tab === 'Party' && <PartyTab />}
        {tab === 'Encounters' && <EncountersTab onSent={() => setTab('Combat')} />}
        {tab === 'Story' && <StoryTab onFight={() => setTab('Combat')} />}
        {tab === 'Map' && <MapTab view={mapView} setView={setMapView} onFight={() => setTab('Combat')} />}
        {tab === 'Session' && <SessionTab />}
      </main>
      {appearanceOpen ? <AppearancePanel onClose={closeAppearance} /> : <Sidebar />}
      <ConditionList />
    </div>
  )
}
