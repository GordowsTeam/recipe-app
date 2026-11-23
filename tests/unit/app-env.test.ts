import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  announceStartup,
  mocksAllowed,
  resetStartupAnnouncement,
  resolveAppEnv,
  startupMessage,
} from 'src/utils/app-env'

describe('resolveAppEnv + mocksAllowed', () => {
  it('test → mocks permitidos', () => {
    const resolved = resolveAppEnv('test')
    expect(resolved).toEqual({ env: 'test', raw: 'test', known: true })
    expect(mocksAllowed(resolved.env)).toBe(true)
  })

  it.each(['staging', 'production'])('%s → mocks no permitidos', (raw) => {
    const resolved = resolveAppEnv(raw)
    expect(resolved).toEqual({ env: raw, raw, known: true })
    expect(mocksAllowed(resolved.env)).toBe(false)
  })

  it.each([
    ['desconocido', 'local'],
    ['vacío', ''],
    ['en mayúsculas', 'TEST'],
    ['ausente', undefined],
  ])('valor %s → producción, sin mocks', (_case, raw) => {
    const resolved = resolveAppEnv(raw)
    expect(resolved.env).toBe('production')
    expect(resolved.known).toBe(false)
    expect(mocksAllowed(resolved.env)).toBe(false)
  })
})

describe('startupMessage', () => {
  it('test con mocks: lista los features con useMock', () => {
    expect(startupMessage('test', ['home.mealSlots', 'home.alerts'])).toEqual({
      level: 'info',
      text: '[Numa] Mocks activos para: home.mealSlots, home.alerts',
    })
  })

  it('test sin ningún mock', () => {
    expect(startupMessage('test', [])).toEqual({
      level: 'info',
      text: '[Numa] Mocks desactivados: ningún flag con useMock',
    })
  })

  it.each(['staging', 'production'])('%s: mocks no disponibles', (raw) => {
    expect(startupMessage(raw, [])).toEqual({
      level: 'info',
      text: `[Numa] Entorno ${raw}: mocks no disponibles`,
    })
  })

  it('fuera de test ignora la lista de mocks', () => {
    expect(startupMessage('staging', ['home.mealSlots']).text).toBe(
      '[Numa] Entorno staging: mocks no disponibles',
    )
  })

  it('valor desconocido: warn con el valor y aviso de producción', () => {
    expect(startupMessage('local', ['home.mealSlots'])).toEqual({
      level: 'warn',
      text: '[Numa] VITE_ENV="local" no es un entorno conocido: se usa la configuración de producción (mocks no disponibles)',
    })
  })

  it('valor ausente: warn y aviso de producción', () => {
    expect(startupMessage(undefined, [])).toEqual({
      level: 'warn',
      text: '[Numa] VITE_ENV no está definido: se usa la configuración de producción (mocks no disponibles)',
    })
  })
})

describe('announceStartup', () => {
  afterEach(() => resetStartupAnnouncement())

  const logger = () => ({ info: vi.fn(), warn: vi.fn() })

  it('escribe un solo mensaje por carga', () => {
    const log = logger()
    announceStartup('test', ['home.alerts'], log)
    announceStartup('test', ['home.alerts'], log)
    expect(log.info).toHaveBeenCalledTimes(1)
    expect(log.info).toHaveBeenCalledWith('[Numa] Mocks activos para: home.alerts')
    expect(log.warn).not.toHaveBeenCalled()
  })

  it('usa console.warn para un valor desconocido', () => {
    const log = logger()
    announceStartup('local', [], log)
    expect(log.info).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.warn.mock.calls[0]?.[0]).toContain('VITE_ENV="local"')
  })
})
