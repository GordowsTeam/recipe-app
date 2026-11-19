import type { HomeMockScenario } from 'src/types/meal-slot'
import { useFeatureFlags, useMock } from 'src/composables/useFeatureFlags'
import {
  DEFAULT_HOME_MOCK_SCENARIO,
  HOME_MOCK_SCENARIOS,
  mockScenarioNow,
} from 'src/mocks/home-slots.mock'

// Escenario de los mocks del Home elegido por URL (solo test, con MSW activo):
//   /?scenario=critical_alert
// Sin el parámetro se usa DEFAULT_HOME_MOCK_SCENARIO.
// Mientras home.mealSlots use mocks, mueve el reloj de la página a la hora de
// referencia del escenario (MOCK_SCENARIO_CLOCK), también la del de por defecto:
// los mocks tienen horas fijas y con la hora real las tarjetas no cuadran.
// ?clock=real conserva la hora real. Se lee una vez al cargar: navegar dentro
// de la app conserva el escenario.

function scenarioFromUrl(): HomeMockScenario | null {
  if (typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get('scenario')
  return HOME_MOCK_SCENARIOS.find((scenario) => scenario === value) ?? null
}

const selected = scenarioFromUrl()

function realClockRequested(): boolean {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('clock') === 'real'
}

export function activeMockScenario(): HomeMockScenario {
  return selected ?? DEFAULT_HOME_MOCK_SCENARIO
}

// Desplaza Date (sin congelarlo: el reloj sigue avanzando) a la ocurrencia más
// reciente de la hora del escenario. Siempre hacia atrás: así un token de
// sesión vigente no aparece vencido (el guard compara exp con Date.now()).
export function installScenarioClock(): void {
  if (realClockRequested() || !useMock(useFeatureFlags().home.mealSlots)) return
  const scenario = activeMockScenario()
  const RealDate = Date
  const realNow = RealDate.now()
  let target = mockScenarioNow(scenario, new RealDate(realNow)).getTime()
  if (target > realNow) target -= 24 * 60 * 60_000
  const offset = target - realNow

  type DateArgs = ConstructorParameters<DateConstructor>

  class ScenarioDate extends RealDate {
    constructor(...args: DateArgs | []) {
      if (args.length === 0) super(RealDate.now() + offset)
      else super(...args)
    }

    static override now(): number {
      return RealDate.now() + offset
    }
  }

  globalThis.Date = ScenarioDate as DateConstructor
  console.info(`[mocks] escenario "${scenario}", reloj en ${new Date().toLocaleString()}`)
}
