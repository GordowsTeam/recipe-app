import { afterEach, describe, expect, it, vi } from 'vitest'
import { listTestFlags, TEST_OVERRIDES_KEY } from 'src/composables/useFeatureFlags'
import { featureRegistry } from 'src/config/featureRegistry'
import { testFlags } from 'src/config/flags.testing'
import { stagingFlags } from 'src/config/flags.staging'
import { productionFlags } from 'src/config/flags.production'

describe('home.mealSlots (carrusel de comidas)', () => {
  it('está declarado en el registro', () => {
    expect(featureRegistry.home).toContain('mealSlots')
  })
  it('en test está prendido con mock', () => {
    expect(testFlags.home.mealSlots).toEqual({ enabled: true, useMock: true })
  })
  it('en staging y producción está apagado (falta GET /api/home/slots en el back)', () => {
    expect(stagingFlags.home.mealSlots).toBe(false)
    expect(productionFlags.home.mealSlots).toBe(false)
  })
  it('el DevPanel lo lista dentro de home', () => {
    const entry = listTestFlags(testFlags).find(
      (e) => e.section === 'home' && e.feature === 'mealSlots',
    )
    expect(entry?.flag).toEqual({ enabled: true, useMock: true })
  })
})

describe('home.slotsV2 ya no existe', () => {
  it('no está en el registro', () => {
    expect(featureRegistry.home).not.toContain('slotsV2')
  })
  it.each([
    ['test', testFlags.home],
    ['staging', stagingFlags.home],
    ['production', productionFlags.home],
  ])('no está en los flags de %s', (_env, home) => {
    expect(Object.keys(home)).not.toContain('slotsV2')
  })
  it('el DevPanel no lo lista', () => {
    expect(listTestFlags(testFlags).some((e) => e.feature === 'slotsV2')).toBe(false)
  })
})

describe('overrides guardados del DevPanel', () => {
  afterEach(() => {
    localStorage.clear()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  // El ambiente se lee al cargar el módulo: se reimporta con VITE_ENV=test
  async function loadTestFlags() {
    vi.stubEnv('VITE_ENV', 'test')
    vi.resetModules()
    const mod = await import('src/composables/useFeatureFlags')
    return mod.useFeatureFlags()
  }

  it('ignora una clave slotsV2 vieja y aplica el resto', async () => {
    localStorage.setItem(
      TEST_OVERRIDES_KEY,
      JSON.stringify({
        home: {
          slotsV2: { enabled: true, useMock: false },
          mealSlots: { enabled: false, useMock: true },
        },
      }),
    )
    const flags = await loadTestFlags()
    expect(Object.keys(flags.home)).not.toContain('slotsV2')
    expect(flags.home.mealSlots).toEqual({ enabled: false, useMock: true })
    expect(flags.home.alerts).toEqual(testFlags.home.alerts)
  })
})
