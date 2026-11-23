import type { Env } from 'src/types/feature-flags'

// Lógica pura que decide el ambiente a partir de VITE_ENV. No lee
// import.meta.env: lo recibe por parámetro para poder probarse.
//
// Ojo: en el código de la app, las ramas que solo existen en test deben comparar
// el literal `import.meta.env.VITE_ENV === 'test'` (como src/utils/clock.ts y
// MainLayout): Vite lo reemplaza en build y el minificador elimina la rama.
// Pasar el valor por esta función impide esa eliminación.

const KNOWN_ENVS: readonly Env[] = ['test', 'staging', 'production']

export interface ResolvedEnv {
  // Ambiente efectivo. Si VITE_ENV falta o es desconocido: production
  env: Env
  // VITE_ENV tal como llegó (undefined si no está definido)
  raw: string | undefined
  known: boolean
}

export function resolveAppEnv(raw: string | undefined): ResolvedEnv {
  const known = KNOWN_ENVS.includes(raw as Env)
  return { env: known ? (raw as Env) : 'production', raw, known }
}

// Solo test puede usar mocks (MSW) y DevPanel
export function mocksAllowed(env: Env): boolean {
  return env === 'test'
}

export interface StartupMessage {
  level: 'info' | 'warn'
  text: string
}

// Mensaje de consola al arrancar. `mockFeatures` son los nombres de los flags
// con useMock: true (solo se usan en test). No incluye datos del usuario.
export function startupMessage(raw: string | undefined, mockFeatures: string[]): StartupMessage {
  const { env, known } = resolveAppEnv(raw)

  if (!known) {
    const found = raw === undefined ? 'VITE_ENV no está definido' : `VITE_ENV="${raw}" no es un entorno conocido`
    return {
      level: 'warn',
      text: `[Numa] ${found}: se usa la configuración de producción (mocks no disponibles)`,
    }
  }

  if (!mocksAllowed(env)) {
    return { level: 'info', text: `[Numa] Entorno ${env}: mocks no disponibles` }
  }

  return mockFeatures.length > 0
    ? { level: 'info', text: `[Numa] Mocks activos para: ${mockFeatures.join(', ')}` }
    : { level: 'info', text: '[Numa] Mocks desactivados: ningún flag con useMock' }
}

type StartupLogger = Pick<Console, 'info' | 'warn'>

let announced = false

// Escribe el mensaje de arranque una sola vez por carga de la página
export function announceStartup(
  raw: string | undefined,
  mockFeatures: string[],
  logger: StartupLogger = console,
): void {
  if (announced) return
  announced = true
  const { level, text } = startupMessage(raw, mockFeatures)
  logger[level](text)
}

// Solo para tests
export function resetStartupAnnouncement(): void {
  announced = false
}
