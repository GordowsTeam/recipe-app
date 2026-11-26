import 'src/mocks/sentinel'
import { MEAL_SCRIPT_IDS, type MealScriptId } from 'src/mocks/meal-scripts'
import {
  DAY_MEALS,
  DAY_PRESET_IDS,
  DAY_PRESETS,
  DEFAULT_DAY_PRESET,
  TEMPORARY_MEALS,
  resetMockSlotUpdates,
  type DayPlan,
  type DayPresetId,
} from 'src/mocks/home-slots.mock'

// Plan del día de los mocks del Home (solo test, con MSW activo): qué guion
// sigue cada comida (slotId → scriptId, ver src/mocks/home-slots.mock.ts).
//
// Se arranca desde un preset (DevPanel → "Día de los mocks", o ?scenario=dia_normal
// en la URL) y luego se puede cambiar el guion de cada comida y agregar o quitar
// las comidas temporales (DevPanel, sección "Hora de la app"). El plan completo
// se guarda en localStorage (TEST_SCENARIO_KEY) como JSON { plan } para que
// sobreviva a recargas. La clave también acepta el id de un preset (formato
// anterior, el que escribe yarn shots). Un ?scenario= válido en la URL al
// cargar gana y se guarda. Sin nada guardado se usa DEFAULT_DAY_PRESET.
// La hora no se toca aquí: los mocks leen getNow() (src/utils/clock.ts).

export const TEST_SCENARIO_KEY = 'numa-test-scenario'

const KNOWN_SLOTS = new Set([...DAY_MEALS, ...TEMPORARY_MEALS].map((meal) => meal.id))
const TEMPORARY_SLOTS = new Set(TEMPORARY_MEALS.map((meal) => meal.id))

function asPreset(value: string | null): DayPresetId | null {
  return DAY_PRESET_IDS.find((preset) => preset === value) ?? null
}

function asScript(value: unknown): MealScriptId | null {
  return MEAL_SCRIPT_IDS.find((id) => id === value) ?? null
}

// Plan guardado: id de preset o { plan }. Ignora comidas o guiones desconocidos.
export function parseStoredPlan(raw: string | null): DayPlan | null {
  if (raw === null) return null
  const preset = asPreset(raw)
  if (preset) return DAY_PRESETS[preset].plan
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return null
    const stored = (value as { plan?: unknown }).plan
    if (typeof stored !== 'object' || stored === null) return null
    const plan: Record<string, MealScriptId> = {}
    for (const [slotId, scriptId] of Object.entries(stored)) {
      const script = asScript(scriptId)
      if (KNOWN_SLOTS.has(slotId) && script) plan[slotId] = script
    }
    return plan
  } catch {
    return null
  }
}

// Forma canónica para comparar planes: cada comida del día base con su guion
// (sin guion = 'unplanned') y las temporales solo si están
function normalize(plan: DayPlan): string {
  const entries = [
    ...DAY_MEALS.map((meal) => [meal.id, plan[meal.id] ?? 'unplanned']),
    ...TEMPORARY_MEALS.filter((meal) => plan[meal.id] !== undefined).map((meal) => [
      meal.id,
      plan[meal.id],
    ]),
  ]
  return JSON.stringify(entries)
}

// Preset al que corresponde el plan; null si ninguno ("Personalizado")
export function presetOfPlan(plan: DayPlan): DayPresetId | null {
  const key = normalize(plan)
  return DAY_PRESET_IDS.find((id) => normalize(DAY_PRESETS[id].plan) === key) ?? null
}

function readStored(): DayPlan | null {
  try {
    return parseStoredPlan(localStorage.getItem(TEST_SCENARIO_KEY))
  } catch {
    return null
  }
}

function store(next: DayPlan): void {
  try {
    localStorage.setItem(TEST_SCENARIO_KEY, JSON.stringify({ plan: next }))
  } catch {
    /* sin localStorage el plan dura hasta recargar */
  }
}

// Un cambio desde el panel gana sobre la URL: se quita ?scenario= para que una
// recarga no vuelva al preset de la URL
function dropScenarioParam(): void {
  const url = new URL(window.location.href)
  if (url.searchParams.has('scenario')) {
    url.searchParams.delete('scenario')
    window.history.replaceState(window.history.state, '', url)
  }
}

let plan: DayPlan = DAY_PRESETS[DEFAULT_DAY_PRESET].plan

if (import.meta.env.VITE_ENV === 'test' && typeof window !== 'undefined') {
  const fromUrl = asPreset(new URLSearchParams(window.location.search).get('scenario'))
  if (fromUrl) store(DAY_PRESETS[fromUrl].plan)
  plan = (fromUrl ? DAY_PRESETS[fromUrl].plan : readStored()) ?? plan
}

export function activeMockPlan(): DayPlan {
  return plan
}

export function activeMockPreset(): DayPresetId | null {
  return presetOfPlan(plan)
}

// Cambia todo el día a un preset sin recargar; quien llama vuelve a pedir los datos.
// Borra los "Ya lo comí" en memoria.
export function setMockPreset(next: DayPresetId): void {
  if (import.meta.env.VITE_ENV !== 'test') return
  plan = DAY_PRESETS[next].plan
  store(plan)
  resetMockSlotUpdates()
  dropScenarioParam()
}

// Cambia el guion de una sola comida sin tocar las demás. Una comida temporal
// que no estaba en el plan se agrega con ese guion.
export function setMealScript(slotId: string, scriptId: MealScriptId): void {
  if (import.meta.env.VITE_ENV !== 'test' || !KNOWN_SLOTS.has(slotId)) return
  plan = { ...plan, [slotId]: scriptId }
  store(plan)
  dropScenarioParam()
}

// Agrega (con 'unplanned') o quita una comida temporal (el Lonche)
export function setTemporaryMeal(slotId: string, on: boolean): void {
  if (import.meta.env.VITE_ENV !== 'test' || !TEMPORARY_SLOTS.has(slotId)) return
  if (on === (plan[slotId] !== undefined)) return
  if (on) {
    plan = { ...plan, [slotId]: 'unplanned' }
  } else {
    plan = Object.fromEntries(Object.entries(plan).filter(([id]) => id !== slotId))
  }
  store(plan)
  dropScenarioParam()
}

// "HH:MM" sugerida del preset activo; null si el plan ya no es un preset
export function suggestedScenarioTime(): string | null {
  const active = activeMockPreset()
  return active ? DAY_PRESETS[active].clock : null
}
