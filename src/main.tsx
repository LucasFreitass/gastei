import '@fontsource-variable/archivo/wdth.css'
import './estilo.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { banco, emDemonstracao } from './dados/atual.ts'
import { comecarExemplo } from './dados/exemplo.ts'
import { diaDeHoje } from './dominio/datas.ts'

const raiz = document.getElementById('raiz')
if (!raiz) throw new Error('A página não tem o elemento #raiz')

if (emDemonstracao) await comecarExemplo(banco, diaDeHoje())

createRoot(raiz).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
