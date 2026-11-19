import type { HomeMockScenario } from 'src/types/meal-slot'
import {
  DEFAULT_HOME_MOCK_SCENARIO,
  HOME_MOCK_SCENARIOS,
  MOCK_SCENARIO_CLOCK,
} from 'src/mocks/home-slots.mock'

// Escenario de los mocks del Home elegido por URL (solo test, con MSW activo):
//   /?scenario=critical_alert
// Sin el parámetro se usa DEFAULT_HOME_MOCK_SCENARIO. Se lee una vez al cargar:
// navegar dentro de la app conserva el escenario.
// La hora no se toca aquí: los mocks leen getNow() (src/utils/clock.ts) y la hora
// sugerida del escenario se aplica desde el DevPanel ("Usar hora sugerida").

function scenarioFromUrl(): HomeMockScenario | null {
  if (typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get('scenario')
  return HOME_MOCK_SCENARIOS.find((scenario) => scenario === value) ?? null
}

const selected = scenarioFromUrl()

export function activeMockScenario(): HomeMockScenario {
  return selected ?? DEFAULT_HOME_MOCK_SCENARIO
}

// "HH:MM" a la que el escenario activo se ve como lo describe
export function suggestedScenarioTime(): string {
  return MOCK_SCENARIO_CLOCK[activeMockScenario()]
}
