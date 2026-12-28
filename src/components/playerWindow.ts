import { useStore } from '../store'

const isTauri = () => '__TAURI_INTERNALS__' in window

/** Opens the player screen in its own window: a Tauri window in the desktop app, a browser window otherwise. */
export async function openPlayerScreen() {
  const url = `${location.pathname}?view=player`
  if (!isTauri()) {
    window.open(url, 'dnd-player', 'width=1280,height=800')
    return
  }
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
  const existing = await WebviewWindow.getByLabel('player')
  if (existing) return existing.setFocus()
  const win = new WebviewWindow('player', { url, title: 'DnD Machine: players', width: 1280, height: 800 })
  win.once('tauri://error', (e) => alert(`Could not open the player screen: ${JSON.stringify(e.payload)}`))
}

/** The player window only reads the save: writing back could overwrite a newer change from the DM's window. */
export function makeSaveReadOnly() {
  const storage = useStore.persist.getOptions().storage
  if (!storage) return
  useStore.persist.setOptions({ storage: { getItem: (name) => storage.getItem(name), setItem: () => {}, removeItem: () => {} } })
}
