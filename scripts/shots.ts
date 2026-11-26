// Capturas del Home a 390 px con Playwright (solo para revisar pantallas en local).
//
//   yarn shots                      → todas las de SHOTS
//   yarn shots dia_normal           → solo las de ese preset
//   SHOTS_URL=http://localhost:9000/spa/ yarn shots
//
// Requiere `quasar dev` corriendo (VITE_ENV=test, con MSW). Antes de cargar la
// página escribe en localStorage la sesión simulada, la hora congelada y el
// preset de los mocks, así cada captura no depende de lo que haya en el
// navegador. Las imágenes quedan en screenshots/ (ignorado en .gitignore).
// Corre con Node >= 23 (ejecuta TypeScript sin compilar).

import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, devices } from '@playwright/test'

interface Shot {
  preset: string
  time: string // "HH:MM", hora congelada en el día de hoy
}

const SHOTS: readonly Shot[] = [
  { preset: 'dia_normal', time: '07:30' },
  { preset: 'dia_normal', time: '08:30' },
  { preset: 'dia_normal', time: '13:30' },
  { preset: 'dia_normal', time: '21:00' },
  { preset: 'dia_desordenado', time: '13:30' },
  { preset: 'dia_desordenado', time: '21:00' },
  { preset: 'dia_rescate', time: '12:30' },
  { preset: 'dia_prep', time: '13:00' },
  { preset: 'por_defecto', time: '07:30' },
]

const BASE_URL = process.env.SHOTS_URL ?? 'http://localhost:9000/spa/'
const OUT_DIR = join(process.cwd(), 'screenshots')

// Mismas claves que src/utils/test-auth.ts, src/utils/clock.ts y src/mocks/scenario.ts
const AUTH_KEY = 'numa-test-auth'
const CLOCK_KEY = 'numa-test-clock'
const SCENARIO_KEY = 'numa-test-scenario'

const pad = (n: number): string => String(n).padStart(2, '0')

function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

async function devServerUp(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) })
    return response.ok
  } catch {
    return false
  }
}

async function main(): Promise<void> {
  if (!(await devServerUp(BASE_URL))) {
    console.error(`No responde ${BASE_URL}. Arranca primero \`quasar dev\` (yarn dev).`)
    process.exit(1)
  }

  const only = process.argv[2]
  const shots = only ? SHOTS.filter((shot) => shot.preset === only) : SHOTS
  if (!shots.length) {
    console.error(`No hay capturas para "${only}".`)
    process.exit(1)
  }

  await mkdir(OUT_DIR, { recursive: true })
  const browser = await chromium.launch()
  const date = today()

  try {
    for (const shot of shots) {
      // Viewport de 390x844, táctil y móvil: Quasar ve un teléfono (barra inferior)
      const context = await browser.newContext({
        ...devices['iPhone 13'],
        viewport: { width: 390, height: 844 },
        locale: 'es-MX',
      })
      await context.addInitScript(
        ({ keys, values }) => {
          localStorage.setItem(keys.auth, '1')
          localStorage.setItem(keys.clock, JSON.stringify({ mode: 'frozen', iso: values.iso }))
          localStorage.setItem(keys.scenario, values.preset)
        },
        {
          keys: { auth: AUTH_KEY, clock: CLOCK_KEY, scenario: SCENARIO_KEY },
          values: { iso: `${date}T${shot.time}`, preset: shot.preset },
        },
      )

      const page = await context.newPage()
      await page.goto(BASE_URL, { waitUntil: 'networkidle' })
      // Espera a que el carrusel o su estado final reemplacen al skeleton
      await page.waitForSelector('.home-slots', { timeout: 15_000 })
      await page.waitForFunction(
        () => !document.querySelector('.home-slots [aria-busy="true"]'),
        null,
        {
          timeout: 15_000,
        },
      )
      await page.waitForTimeout(400) // transiciones del carrusel

      const file = join(OUT_DIR, `${shot.preset}-${shot.time.replace(':', '')}.png`)
      await page.screenshot({ path: file, fullPage: true })
      console.log(`✔ ${file}`)
      await context.close()
    }
  } finally {
    await browser.close()
  }
}

await main()
