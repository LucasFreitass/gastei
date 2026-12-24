import { defineConfig, devices } from '@playwright/test'

const naNuvem = Boolean(process.env.CI)

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 20_000,
  forbidOnly: naNuvem,
  retries: naNuvem ? 1 : 0,
  use: {
    baseURL: 'http://localhost:4190',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    actionTimeout: 5_000,
  },
  projects: [
    { name: 'chrome', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    // O motor do Safari roda só na nuvem, para não exigir outro navegador aqui.
    ...(naNuvem ? [{ name: 'safari', use: { ...devices['iPhone 15'] } }] : []),
  ],
  webServer: [
    {
      command: 'npx vite preview --mode teste --outDir dist-teste --port 4190 --strictPort',
      port: 4190,
      reuseExistingServer: false,
    },
    { command: 'node e2e/supabase-local.ts', port: 4191, reuseExistingServer: false },
  ],
})
