import type { HomeMockScenario } from 'src/types/meal-slot'
import {
  DEFAULT_HOME_MOCK_SCENARIO,
  HOME_MOCK_SCENARIOS,
  MOCK_SCENARIO_CLOCK,
  resetMockSlotUpdates,
} from 'src/mocks/home-slots.mock'

// Escenario de los mocks del Home (solo test, con MSW activo). Se elige desde el
// DevPanel ("Escenario de los mocks") o por URL: /?scenario=critical_alert.
// Se guarda en localStorage (TEST_SCENARIO_KEY) para que sobreviva a recargas;
// un ?scenario= válido en la URL al cargar gana y se guarda.
// Sin ninguno de los dos se usa DEFAULT_HOME_MOCK_SCENARIO.
// La hora no se toca aquí: los mocks leen getNow() (src/utils/clock.ts) y el
// DevPanel aplica la hora sugerida del escenario al elegirlo.

export const TEST_SCENARIO_KEY = 'numa-test-scenario'

function asScenario(value: string | null): HomeMockScenario | null {
  return HOME_MOCK_SCENARIOS.find((scenario) => scenario === value) ?? null
}

function readStored(): HomeMockScenario | null {
  try {
    return asScenario(localStorage.getItem(TEST_SCENARIO_KEY))
  } catch {
    return null
  }
}

function store(scenario: HomeMockScenario): void {
  try {
    localStorage.setItem(TEST_SCENARIO_KEY, scenario)
  } catch {
    /* sin localStorage el escenario dura hasta recargar */
  }
}

let selected: HomeMockScenario | null = null

if (import.meta.env.VITE_ENV === 'test' && typeof window !== 'undefined') {
  const fromUrl = asScenario(new URLSearchParams(window.location.search).get('scenario'))
  if (fromUrl) store(fromUrl)
  selected = fromUrl ?? readStored()
}

export function activeMockScenario(): HomeMockScenario {
  return selected ?? DEFAULT_HOME_MOCK_SCENARIO
}

// Cambia el escenario sin recargar; quien llama vuelve a pedir los datos.
// Borra las comidas marcadas como hechas del escenario anterior y quita
// ?scenario= de la URL para que una recarga no vuelva al de la URL.
export function setMockScenario(scenario: HomeMockScenario): void {
  if (import.meta.env.VITE_ENV !== 'test') return
  selected = scenario
  store(scenario)
  resetMockSlotUpdates()
  const url = new URL(window.location.href)
  if (url.searchParams.has('scenario')) {
    url.searchParams.delete('scenario')
    window.history.replaceState(window.history.state, '', url)
  }
}

// "HH:MM" a la que el escenario activo se ve como lo describe
export function suggestedScenarioTime(): string {
  return MOCK_SCENARIO_CLOCK[activeMockScenario()]
}
