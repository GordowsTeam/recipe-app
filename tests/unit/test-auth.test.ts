import { afterEach, describe, expect, it, vi } from 'vitest'

// Sesión simulada (src/utils/test-auth.ts). El módulo lee ?mockAuth= al cargar,
// así que cada caso lo importa de nuevo.
async function load() {
  vi.resetModules()
  return import('src/utils/test-auth')
}

afterEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  vi.unstubAllEnvs()
})

describe('sesión simulada', () => {
  it('por defecto está apagada y no hay usuario falso', async () => {
    const auth = await load()
    expect(auth.isMockAuthActive()).toBe(false)
    expect(auth.mockSessionUser()).toBeNull()
  })

  it('?mockAuth=1 la prende, la guarda y se quita de la URL', async () => {
    window.history.replaceState(null, '', '/spa/?mockAuth=1&scenario=dia_normal')
    const auth = await load()
    expect(auth.isMockAuthActive()).toBe(true)
    expect(localStorage.getItem(auth.TEST_AUTH_KEY)).toBe('1')
    expect(window.location.search).toBe('?scenario=dia_normal')
    expect(auth.mockSessionUser()).toEqual({
      userId: 'u1',
      name: 'Cass',
      initial: 'C',
      plan: 'free',
      role: 'owner',
    })
  })

  it('?mockAuth=0 la apaga', async () => {
    localStorage.setItem('numa-test-auth', '1')
    window.history.replaceState(null, '', '/spa/?mockAuth=0')
    const auth = await load()
    expect(auth.isMockAuthActive()).toBe(false)
  })

  it('setMockAuth prende y apaga', async () => {
    const auth = await load()
    auth.setMockAuth(true)
    expect(auth.isMockAuthActive()).toBe(true)
    auth.setMockAuth(false)
    expect(auth.isMockAuthActive()).toBe(false)
  })

  it.each(['staging', 'production'])('con VITE_ENV=%s no existe', async (env) => {
    localStorage.setItem('numa-test-auth', '1')
    vi.stubEnv('VITE_ENV', env)
    const auth = await load()
    expect(auth.isMockAuthActive()).toBe(false)
    expect(auth.mockSessionUser()).toBeNull()
    auth.setMockAuth(true)
    expect(localStorage.getItem('numa-test-auth')).toBe('1') // no tocó nada
  })
})
