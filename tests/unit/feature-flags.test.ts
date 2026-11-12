import { describe, expect, it } from 'vitest'
import { listTestFlags } from 'src/composables/useFeatureFlags'
import { featureRegistry } from 'src/config/featureRegistry'
import { testFlags } from 'src/config/flags.testing'
import { stagingFlags } from 'src/config/flags.staging'
import { productionFlags } from 'src/config/flags.production'

describe('home.slotsV2', () => {
  it('está declarado en el registro', () => {
    expect(featureRegistry.home).toContain('slotsV2')
  })
  it('en test está prendido con mock', () => {
    expect(testFlags.home.slotsV2).toEqual({ enabled: true, useMock: true })
  })
  it('en staging y producción está apagado', () => {
    expect(stagingFlags.home.slotsV2).toBe(false)
    expect(productionFlags.home.slotsV2).toBe(false)
  })
  it('el DevPanel lo lista dentro de home', () => {
    const entry = listTestFlags(testFlags).find(
      (e) => e.section === 'home' && e.feature === 'slotsV2',
    )
    expect(entry?.flag).toEqual({ enabled: true, useMock: true })
  })
})
