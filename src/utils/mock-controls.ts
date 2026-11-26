// Puente entre el DevPanel y los mocks del Home (solo test).
//
// Nada fuera de src/mocks importa de src/mocks (regla no-restricted-imports en
// eslint.config.js): el único punto de entrada es el import dinámico de
// boot/msw.ts, que solo corre en test. Ese boot registra aquí los controles y
// el DevPanel los lee. Este archivo no tiene datos de mocks: si MSW no arrancó,
// mockControls() devuelve null y el panel oculta la sección.

export interface MockDayPresetOption {
  id: string
  clock: string // "HH:MM": hora sugerida
}

export interface MockScriptOption {
  id: string
  label: string // nombre en español para el select
}

export interface MockMealOption {
  slotId: string
  label: string // "Desayuno"
  clock: string // "HH:MM"
  temporary: boolean // comida temporal (Lonche): se puede quitar del día
}

export interface MockMealRow extends MockMealOption {
  scriptId: string
}

export interface MockControls {
  presets: readonly MockDayPresetOption[]
  scripts: readonly MockScriptOption[]
  temporaryMeals: readonly MockMealOption[]
  activePreset: () => string | null // null: el plan no coincide con ningún preset
  setPreset: (id: string) => void
  meals: () => MockMealRow[] // comidas del plan activo, en orden de hora
  setMealScript: (slotId: string, scriptId: string) => void
  setTemporaryMeal: (slotId: string, on: boolean) => void
}

let controls: MockControls | null = null

export function registerMockControls(next: MockControls): void {
  if (import.meta.env.VITE_ENV !== 'test') return
  controls = next
}

export function mockControls(): MockControls | null {
  if (import.meta.env.VITE_ENV !== 'test') return null
  return controls
}
