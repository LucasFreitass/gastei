import '@fontsource-variable/archivo/wdth.css'
import './estilo.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { TelaDoMes } from './telas/TelaDoMes.tsx'

const raiz = document.getElementById('raiz')
if (!raiz) throw new Error('A página não tem o elemento #raiz')

createRoot(raiz).render(
  <StrictMode>
    <TelaDoMes />
  </StrictMode>,
)
