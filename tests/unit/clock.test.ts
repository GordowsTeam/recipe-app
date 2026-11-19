import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  TEST_CLOCK_KEY,
  clearClockOverride,
  getNow,
  readClockOverride,
  setClockOverride,
} from 'src/utils/clock'
import { buildMockSlots, MOCK_SLOT_IDS } from 'src/mocks/home-slots.mock'
import { deriveSlotDisplayState } from 'src/utils/meal-slots'

const REAL = new Date(2026, 10, 19, 9, 0) // 9:00 am local del "dispositivo"
const MIN = 60_000

beforeEach(() => {
  vi.stubEnv('VITE_ENV', 'test')
  vi.useFakeTimers()
  vi.setSystemTime(REAL)
  localStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  localStorage.clear()
})

describe('getNow', () => {
  it('sin override devuelve la hora real', () => {
    expect(getNow().getTime()).toBe(REAL.getTime())
  })

  it('congelada: siempre la misma hora aunque pase el tiempo', () => {
    setClockOverride('frozen', '2026-11-19T14:00')
    const first = getNow()
    vi.advanceTimersByTime(30 * MIN)
    expect(getNow().getTime()).toBe(first.getTime())
    expect([first.getHours(), first.getMinutes()]).toEqual([14, 0])
  })

  it('corriendo: parte de la hora elegida y avanza con el desfase guardado', () => {
    setClockOverride('running', '2026-11-19T14:00')
    expect(readClockOverride()?.offsetMs).toBe(5 * 60 * MIN)
    expect(getNow().getHours()).toBe(14)
    vi.advanceTimersByTime(25 * MIN)
    const later = getNow()
    expect([later.getHours(), later.getMinutes()]).toEqual([14, 25])
  })

  it('la hora elegida es local, sin mezclar UTC', () => {
    setClockOverride('frozen', '2026-11-19T07:30')
    expect(getNow().getTime()).toBe(new Date(2026, 10, 19, 7, 30).getTime())
  })

  it('"Hora real" borra el override', () => {
    setClockOverride('frozen', '2026-11-19T14:00')
    clearClockOverride()
    expect(localStorage.getItem(TEST_CLOCK_KEY)).toBeNull()
    expect(getNow().getTime()).toBe(REAL.getTime())
  })

  it.each(['staging', 'production'])('con VITE_ENV=%s ignora el override guardado', (env) => {
    localStorage.setItem(
      TEST_CLOCK_KEY,
      JSON.stringify({ mode: 'frozen', iso: '2026-11-19T14:00' }),
    )
    vi.stubEnv('VITE_ENV', env)
    expect(readClockOverride()).toBeNull()
    expect(getNow().getTime()).toBe(REAL.getTime())
  })

  it.each([
    ['JSON roto', '{mode: frozen'],
    ['no es objeto', '"14:00"'],
    ['null', 'null'],
    ['modo desconocido', JSON.stringify({ mode: 'paused', iso: '2026-11-19T14:00' })],
    ['iso con zona UTC', JSON.stringify({ mode: 'frozen', iso: '2026-11-19T14:00:00Z' })],
    ['iso imposible', JSON.stringify({ mode: 'frozen', iso: '2026-13-45T99:99' })],
    ['running sin offsetMs', JSON.stringify({ mode: 'running', iso: '2026-11-19T14:00' })],
    [
      'offsetMs no numérico',
      JSON.stringify({ mode: 'running', iso: '2026-11-19T14:00', offsetMs: 'x' }),
    ],
  ])('override inválido (%s): se ignora sin lanzar', (_name, raw) => {
    localStorage.setItem(TEST_CLOCK_KEY, raw)
    expect(() => getNow()).not.toThrow()
    expect(readClockOverride()).toBeNull()
    expect(getNow().getTime()).toBe(REAL.getTime())
  })
})

describe('mocks con la hora simulada', () => {
  // El mismo escenario, sin tocar los datos: solo cambia la hora de la app
  function statesAt(hhmm: string): Record<string, string> {
    setClockOverride('frozen', `2026-11-19T${hhmm}`)
    const now = getNow()
    const { slots } = buildMockSlots('in_progress') // día y horas desde getNow()
    return Object.fromEntries(slots.map((s) => [s.id, deriveSlotDisplayState(s, now)]))
  }

  it('los slots caen en el día de la hora simulada, a sus horas fijas', () => {
    setClockOverride('frozen', '2026-12-24T14:00')
    const [breakfast, lunch, , dinner] = buildMockSlots('in_progress').slots
    const hm = (iso = '') => [
      new Date(iso).getDate(),
      new Date(iso).getHours(),
      new Date(iso).getMinutes(),
    ]
    expect(hm(breakfast?.targetTime)).toEqual([24, 8, 0])
    expect(hm(lunch?.targetTime)).toEqual([24, 14, 0])
    expect(hm(dinner?.targetTime)).toEqual([24, 20, 30])
  })

  it('a las 14:00, 14:45 y 17:00 los estados derivados avanzan', () => {
    const lunch = MOCK_SLOT_IDS.lunch
    const snack = MOCK_SLOT_IDS.snack
    // comida en preparación con fin estimado 1:55 pm; lonche planeado, empieza 4:30 pm
    expect(statesAt('14:00')).toMatchObject({ [lunch]: 'delayed_end', [snack]: 'planned' })
    expect(statesAt('14:45')).toMatchObject({ [lunch]: 'delayed_end', [snack]: 'planned' })
    expect(statesAt('17:00')).toMatchObject({ [lunch]: 'stale', [snack]: 'delayed_start' })
  })

  it('una comida planeada pasa de planned a delayed_start y luego a stale', () => {
    const snack = MOCK_SLOT_IDS.snack // 5:30 pm, empieza 4:30 pm, stale tras 7:00 pm
    expect(statesAt('14:00')[snack]).toBe('planned')
    expect(statesAt('17:00')[snack]).toBe('delayed_start')
    expect(statesAt('19:30')[snack]).toBe('stale')
  })
})
