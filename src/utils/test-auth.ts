// Sesión simulada (solo test): abrir la app y revisar pantallas sin Cognito.
//
// Se activa desde el DevPanel ("Sesión simulada") o con ?mockAuth=1 en la URL
// (?mockAuth=0 la apaga) y se guarda en localStorage (TEST_AUTH_KEY). Por defecto
// está apagada: sin ella, quasar dev pide Cognito como siempre.
// Con ella activa, el guard del router no redirige a Cognito y la app usa un
// usuario falso coherente con los mocks (Cass, owner de la casa). No hay token:
// las peticiones a la API real fallan y las secciones en modo API muestran su error.
//
// Todas las ramas van detrás del literal `import.meta.env.VITE_ENV === 'test'`
// (como src/utils/clock.ts): en staging/producción el build las elimina y
// scripts/check-dist.mjs verifica que TEST_AUTH_KEY no llegue a dist/.

export const TEST_AUTH_KEY = 'numa-test-auth'

export interface SessionUser {
  userId: string
  name: string
  initial: string
  plan: 'free' | 'pro' | 'family'
  role: 'owner' | 'member' | 'guest'
}

function readFlag(): boolean {
  try {
    return localStorage.getItem(TEST_AUTH_KEY) === '1'
  } catch {
    return false
  }
}

function writeFlag(on: boolean): void {
  try {
    if (on) localStorage.setItem(TEST_AUTH_KEY, '1')
    else localStorage.removeItem(TEST_AUTH_KEY)
  } catch {
    /* sin localStorage no hay sesión simulada */
  }
}

// ?mockAuth=1 / ?mockAuth=0 al cargar: se guarda y se quita de la URL
function applyFromUrl(): void {
  const url = new URL(window.location.href)
  const value = url.searchParams.get('mockAuth')
  if (value !== '1' && value !== '0') return
  writeFlag(value === '1')
  url.searchParams.delete('mockAuth')
  window.history.replaceState(window.history.state, '', url)
}

if (import.meta.env.VITE_ENV === 'test' && typeof window !== 'undefined') {
  applyFromUrl()
}

export function isMockAuthActive(): boolean {
  if (import.meta.env.VITE_ENV !== 'test') return false
  return readFlag()
}

// Quien llama recarga la app: el guard y el layout leen la sesión al arrancar
export function setMockAuth(on: boolean): void {
  if (import.meta.env.VITE_ENV !== 'test') return
  writeFlag(on)
}

// Usuario falso de la sesión simulada; null si no está activa
export function mockSessionUser(): SessionUser | null {
  if (import.meta.env.VITE_ENV !== 'test' || !readFlag()) return null
  return { userId: 'u1', name: 'Cass', initial: 'C', plan: 'free', role: 'owner' }
}
