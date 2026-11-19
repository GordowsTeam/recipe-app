// Fuente única de la hora de la app. Es la única función que lee el reloj: el
// resto (useNow, mocks, handlers MSW) llama a getNow() y las reglas puras
// siguen recibiendo now por parámetro.
//
// Solo en test, el DevPanel puede guardar una hora simulada en localStorage
// (TEST_CLOCK_KEY). Las ramas del override están detrás de
// `import.meta.env.VITE_ENV === 'test'`, que Vite reemplaza por un literal en el
// build: en staging/producción quedan como código muerto y el minificador las
// elimina (la clave ni siquiera aparece en dist/).

export const TEST_CLOCK_KEY = 'numa-test-clock'

// Evento de window con el que useNow() se entera de un cambio sin recargar
const CLOCK_CHANGE_EVENT = 'numa-test-clock-change'

// frozen: la hora elegida, sin avanzar.
// running: parte de la hora elegida y avanza; offsetMs = elegida − real al guardar.
// iso es hora local del dispositivo sin zona ("2026-11-19T14:00"), nunca UTC.
export type TestClockMode = 'frozen' | 'running'

export interface TestClockOverride {
  mode: TestClockMode
  iso: string
  offsetMs?: number
}

const LOCAL_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/

function parseOverride(raw: string | null): TestClockOverride | null {
  if (raw === null) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return null
    const { mode, iso, offsetMs } = value as Record<string, unknown>
    if (mode !== 'frozen' && mode !== 'running') return null
    if (typeof iso !== 'string' || !LOCAL_ISO.test(iso)) return null
    if (Number.isNaN(new Date(iso).getTime())) return null
    if (mode === 'running') {
      if (typeof offsetMs !== 'number' || !Number.isFinite(offsetMs)) return null
      return { mode, iso, offsetMs }
    }
    return { mode, iso }
  } catch {
    return null
  }
}

// Override vigente y válido; null fuera de test, sin localStorage o si es inválido
export function readClockOverride(): TestClockOverride | null {
  if (import.meta.env.VITE_ENV !== 'test') return null
  try {
    return parseOverride(localStorage.getItem(TEST_CLOCK_KEY))
  } catch {
    return null
  }
}

export function getNow(): Date {
  if (import.meta.env.VITE_ENV === 'test') {
    const override = readClockOverride()
    if (override?.mode === 'frozen') return new Date(override.iso)
    if (override?.mode === 'running') return new Date(Date.now() + (override.offsetMs ?? 0))
  }
  return new Date()
}

const pad = (n: number): string => String(n).padStart(2, '0')

// "YYYY-MM-DDTHH:MM" en hora local
export function toLocalMinuteIso(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

// Guarda la hora simulada (solo test). En running el desfase se calcula ahora.
export function setClockOverride(mode: TestClockMode, iso: string): void {
  if (import.meta.env.VITE_ENV !== 'test') return
  const override: TestClockOverride =
    mode === 'running'
      ? { mode, iso, offsetMs: new Date(iso).getTime() - Date.now() }
      : { mode, iso }
  try {
    localStorage.setItem(TEST_CLOCK_KEY, JSON.stringify(override))
  } catch {
    /* sin localStorage no hay hora simulada */
  }
  window.dispatchEvent(new Event(CLOCK_CHANGE_EVENT))
}

export function clearClockOverride(): void {
  if (import.meta.env.VITE_ENV !== 'test') return
  try {
    localStorage.removeItem(TEST_CLOCK_KEY)
  } catch {
    /* nada que borrar */
  }
  window.dispatchEvent(new Event(CLOCK_CHANGE_EVENT))
}

// Avisa cuando cambia la hora simulada; devuelve la función para desuscribirse.
// Fuera de test no registra nada.
export function onClockChange(callback: () => void): () => void {
  if (import.meta.env.VITE_ENV !== 'test' || typeof window === 'undefined') return () => {}
  window.addEventListener(CLOCK_CHANGE_EVENT, callback)
  return () => window.removeEventListener(CLOCK_CHANGE_EVENT, callback)
}
