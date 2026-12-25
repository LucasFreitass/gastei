import { readFileSync, writeFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

/** A política de segurança só libera, além do próprio app, o endereço do banco. */
function lerCabecalhos(modo: string): string {
  const { VITE_SUPABASE_URL = '' } = loadEnv(modo, process.cwd())
  const texto = readFileSync('public/_headers', 'utf8')
  return texto.replace(/ ?\{nuvem\}/, ` ${VITE_SUPABASE_URL}`.trimEnd())
}

function gravarCabecalhos(modo: string): Plugin {
  let pasta = ''
  return {
    name: 'cabecalhos',
    apply: 'build',
    configResolved: ({ build }) => {
      pasta = build.outDir
    },
    writeBundle: () => writeFileSync(`${pasta}/_headers`, lerCabecalhos(modo)),
  }
}

/** A prévia usa os mesmos cabeçalhos da publicação, para os testes valerem. */
function cabecalhosDaPrevia(modo: string): Record<string, string> {
  const [geral = ''] = lerCabecalhos(modo).split('\n\n')
  return Object.fromEntries(
    geral
      .split('\n')
      .slice(1)
      .map((linha) => {
        const corte = linha.indexOf(':')
        return [linha.slice(0, corte).trim(), linha.slice(corte + 1).trim()]
      }),
  )
}

export default defineConfig(({ mode }) => ({
  // Fontes embutidas no CSS seriam bloqueadas pela política de segurança.
  build: { assetsInlineLimit: 0 },
  preview: { headers: cabecalhosDaPrevia(mode) },
  plugins: [
    react(),
    gravarCabecalhos(mode),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icone.svg', 'icone-180.png'],
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
        globIgnores: ['**/*vietnamese*', 'avisos.js'],
        importScripts: ['/avisos.js'],
      },
      manifest: {
        name: 'Gastei',
        short_name: 'Gastei',
        description: 'Quanto você já gastou no mês e o que ainda falta pagar.',
        lang: 'pt-BR',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#eef1f6',
        theme_color: '#eef1f6',
        icons: [
          { src: '/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
}))
