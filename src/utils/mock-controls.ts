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

export interface MockControls {
  presets: readonly MockDayPresetOption[]
  activePreset: () => string | null // null: el plan ya no es un preset
  setPreset: (id: string) => void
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
