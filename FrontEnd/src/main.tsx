import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { initI18n } from './i18n'
import { preloadInitialRoute } from './routeComponents'
import './index.css'
import App from './App'

function renderApp() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <HelmetProvider>
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </HelmetProvider>
    </StrictMode>
  )
}

void Promise.all([
  initI18n(),
  preloadInitialRoute(window.location.pathname),
]).finally(renderApp)
