import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'

import { Home } from './Home'
import { ClientApp } from './client/ClientApp'
import { HostApp } from './host/HostApp'
import { CrownsPage } from './screens/CrownsPage'
import { DrawPage } from './screens/DrawPage'
import { unlockSoundOnTouch } from './sound/player'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root missing from index.html')

unlockSoundOnTouch()

createRoot(root).render(
  <StrictMode>
    {/* Hash routing: GitHub Pages has no rewrite rules, so a deep link like
        /IceBreakers/join/ABCD would 404. #/join/ABCD always resolves. */}
    <HashRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/host" element={<HostApp />} />
        <Route path="/join/:code" element={<ClientApp />} />
        <Route path="/join" element={<ClientApp />} />
        <Route path="/crowns" element={<CrownsPage />} />
        <Route path="/draw" element={<DrawPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  </StrictMode>,
)
