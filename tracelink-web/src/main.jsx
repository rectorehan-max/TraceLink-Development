import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './tailwind.css' // first: sets the Tailwind layer order for the files below
import './index.css'
import App from './App.jsx'
import { startSpotlight } from './lib/spotlight.js'

startSpotlight()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
