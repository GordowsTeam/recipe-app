import { defineBoot } from '#q-app/wrappers'
import type { TestFlags } from 'src/types/feature-flags'
import {
  anyMockActive,
  isTestEnv,
  listTestFlags,
  useFeatureFlags,
} from 'src/composables/useFeatureFlags'
import { announceStartup } from 'src/utils/app-env'
import { registerMockControls } from 'src/utils/mock-controls'

// Intercepta las peticiones a /api/* con datos simulados mientras no exista
// el endpoint real (ver docs/numa-home-design.md). Solo corre con VITE_ENV=test
// y solo si algún feature tiene useMock: true (src/config/flags.testing.ts o
// los overrides del panel de pruebas). En staging/producción nunca arranca.
// Al iniciar deja un único mensaje en consola con el ambiente y los mocks activos.
export default defineBoot(async () => {
  if (!isTestEnv()) {
    announceStartup(import.meta.env.VITE_ENV, [])
    return
  }

  const flags = useFeatureFlags() as TestFlags
  const mockFeatures = listTestFlags(flags)
    .filter(({ flag }) => flag.useMock)
    .map(({ section, feature }) => (feature === null ? section : `${section}.${feature}`))
  announceStartup(import.meta.env.VITE_ENV, mockFeatures)
  if (!anyMockActive(flags)) return

  // Único import de src/mocks fuera de src/mocks (ver eslint.config.js)
  const [{ worker }, { mockDayControls }] = await Promise.all([
    import('src/mocks/browser'),
    import('src/mocks/controls'),
  ])
  registerMockControls(mockDayControls)
  await worker.start({
    onUnhandledRequest: 'bypass', // peticiones sin handler pasan a la red real
    serviceWorker: {
      // build.publicPath sirve la app (y public/) bajo /spa/, no en la raíz
      url: `${import.meta.env.BASE_URL}mockServiceWorker.js`,
    },
  })
})
