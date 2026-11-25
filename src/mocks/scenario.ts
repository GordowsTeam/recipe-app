import 'src/mocks/sentinel'
import type { MealScriptId } from 'src/mocks/meal-scripts'
import {
  DAY_PRESET_IDS,
  DAY_PRESETS,
  DEFAULT_DAY_PRESET,
  resetMockSlotUpdates,
  type DayPlan,
  type DayPresetId,
} from 'src/mocks/home-slots.mock'

// Plan del día de los mocks del Home (solo test, con MSW activo): qué guion
// sigue cada comida (slotId → scriptId, ver src/mocks/home-slots.mock.ts).
// Se arranca desde un preset, elegido en el DevPanel ("Día de los mocks") o por
// URL: /?scenario=dia_normal. El preset se guarda en localStorage
// (TEST_SCENARIO_KEY) para que sobreviva a recargas; un ?scenario= válido en la
// URL al cargar gana y se guarda. Sin ninguno se usa DEFAULT_DAY_PRESET.
// La hora no se toca aquí: los mocks leen getNow() (src/utils/clock.ts) y el
// DevPanel aplica la hora sugerida del preset al elegirlo.

export const TEST_SCENARIO_KEY = 'numa-test-scenario'

function asPreset(value: string | null): DayPresetId | null {
  return DAY_PRESET_IDS.find((preset) => preset === value) ?? null
}

function readStored(): DayPresetId | null {
  try {
    return asPreset(localStorage.getItem(TEST_SCENARIO_KEY))
  } catch {
    return null
  }
}

function store(preset: DayPresetId): void {
  try {
    localStorage.setItem(TEST_SCENARIO_KEY, preset)
  } catch {
    /* sin localStorage el preset dura hasta recargar */
  }
}

let preset: DayPresetId | null = null
let plan: DayPlan = DAY_PRESETS[DEFAULT_DAY_PRESET].plan

if (import.meta.env.VITE_ENV === 'test' && typeof window !== 'undefined') {
  const fromUrl = asPreset(new URLSearchParams(window.location.search).get('scenario'))
  if (fromUrl) store(fromUrl)
  preset = fromUrl ?? readStored()
  if (preset) plan = DAY_PRESETS[preset].plan
}

export function activeMockPlan(): DayPlan {
  return plan
}

// Preset del que salió el plan; null si se cambió el guion de alguna comida
export function activeMockPreset(): DayPresetId | null {
  return preset ?? (plan === DAY_PRESETS[DEFAULT_DAY_PRESET].plan ? DEFAULT_DAY_PRESET : null)
}

// Cambia todo el día a un preset sin recargar; quien llama vuelve a pedir los datos.
// Borra los "Ya lo comí" en memoria y quita ?scenario= de la URL para que una
// recarga no vuelva al de la URL.
export function setMockPreset(next: DayPresetId): void {
  if (import.meta.env.VITE_ENV !== 'test') return
  preset = next
  plan = DAY_PRESETS[next].plan
  store(next)
  resetMockSlotUpdates()
  const url = new URL(window.location.href)
  if (url.searchParams.has('scenario')) {
    url.searchParams.delete('scenario')
    window.history.replaceState(window.history.state, '', url)
  }
}

// Cambia el guion de una sola comida sin tocar las demás (en memoria; todavía
// no se guarda). El plan deja de corresponder a un preset.
export function setMealScript(slotId: string, scriptId: MealScriptId): void {
  if (import.meta.env.VITE_ENV !== 'test') return
  plan = { ...plan, [slotId]: scriptId }
  preset = null
}

// "HH:MM" sugerida del preset activo; null si el plan ya no es un preset
export function suggestedScenarioTime(): string | null {
  const active = activeMockPreset()
  return active ? DAY_PRESETS[active].clock : null
}
