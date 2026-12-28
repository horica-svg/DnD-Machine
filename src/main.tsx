import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/cinzel/400.css'
import '@fontsource/cinzel/600.css'
import '@fontsource/im-fell-english/400.css'
import '@fontsource/im-fell-english/400-italic.css'
import '@fontsource/medievalsharp/400.css'
import './index.css'
import App from './App.tsx'
import { PlayerScreen } from './components/PlayerScreen'
import { makeSaveReadOnly } from './components/playerWindow'
import { startTheming } from './theme'

startTheming()
const playerView = new URLSearchParams(location.search).get('view') === 'player'
if (playerView) makeSaveReadOnly()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {playerView ? <PlayerScreen /> : <App />}
  </StrictMode>,
)
