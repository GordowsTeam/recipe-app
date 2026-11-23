import { describe, expect, it } from 'vitest'
import type { MealSlot, SlotStatus } from 'src/types/meal-slot'
import { CAROUSEL_MAX_SLIDES, STALE_GRACE_MIN } from 'src/config/meal-slots'
import {
  carouselSlots,
  deriveSlotDisplayState,
  groupSlots,
  pickProtagonist,
} from 'src/utils/meal-slots'
import {
  buildMockSlots,
  HOME_MOCK_SCENARIOS,
  MOCK_SLOT_IDS,
  mockScenarioNow,
} from 'src/mocks/home-slots.mock'

const NOW = new Date('2026-11-09T13:00:00-05:00')
const MIN = 60_000
const GRACE = STALE_GRACE_MIN * MIN

// ISO relativo a NOW
const at = (ms: number): string => new Date(NOW.getTime() + ms).toISOString()

let seq = 0
function slot(status: SlotStatus, targetOffsetMs: number, extra: Partial<MealSlot> = {}): MealSlot {
  seq += 1
  return {
    id: `s${seq}`,
    kind: 'base',
    label: `Slot ${seq}`,
    targetTime: at(targetOffsetMs),
    status,
    members: [],
    ...extra,
  }
}

describe('deriveSlotDisplayState', () => {
  describe('unplanned', () => {
    it('antes de targetTime + grace sigue sin planear', () => {
      expect(deriveSlotDisplayState(slot('unplanned', 30 * MIN), NOW)).toBe('unplanned')
    })
    it('justo en targetTime + grace sigue sin planear (borde)', () => {
      expect(deriveSlotDisplayState(slot('unplanned', -GRACE), NOW)).toBe('unplanned')
    })
    it('pasado targetTime + grace queda sin registrar', () => {
      expect(deriveSlotDisplayState(slot('unplanned', -GRACE - 1), NOW)).toBe('stale')
    })
  })

  describe('planned', () => {
    it('sin startBy es planeada mientras no pase la gracia', () => {
      expect(deriveSlotDisplayState(slot('planned', -GRACE), NOW)).toBe('planned')
    })
    it('antes de startBy es planeada', () => {
      const s = slot('planned', 60 * MIN, { startBy: at(10 * MIN) })
      expect(deriveSlotDisplayState(s, NOW)).toBe('planned')
    })
    it('now === startBy sigue planeada (borde)', () => {
      const s = slot('planned', 60 * MIN, { startBy: at(0) })
      expect(deriveSlotDisplayState(s, NOW)).toBe('planned')
    })
    it('pasado startBy hay que empezar', () => {
      const s = slot('planned', 60 * MIN, { startBy: at(-1) })
      expect(deriveSlotDisplayState(s, NOW)).toBe('delayed_start')
    })
    it('now === targetTime + grace con startBy pasado sigue en delayed_start (borde)', () => {
      const s = slot('planned', -GRACE, { startBy: at(-GRACE - 60 * MIN) })
      expect(deriveSlotDisplayState(s, NOW)).toBe('delayed_start')
    })
    it('pasado targetTime + grace queda sin registrar (stale gana a delayed)', () => {
      const s = slot('planned', -GRACE - 1, { startBy: at(-GRACE - 60 * MIN) })
      expect(deriveSlotDisplayState(s, NOW)).toBe('stale')
    })
    it('sin startBy y pasada la gracia queda sin registrar', () => {
      expect(deriveSlotDisplayState(slot('planned', -GRACE - 1), NOW)).toBe('stale')
    })
  })

  describe('in_progress', () => {
    it('antes de estimatedEndAt está en preparación', () => {
      const s = slot('in_progress', 60 * MIN, { estimatedEndAt: at(30 * MIN) })
      expect(deriveSlotDisplayState(s, NOW)).toBe('in_progress')
    })
    it('now === estimatedEndAt sigue en preparación (borde)', () => {
      const s = slot('in_progress', 60 * MIN, { estimatedEndAt: at(0) })
      expect(deriveSlotDisplayState(s, NOW)).toBe('in_progress')
    })
    it('pasado estimatedEndAt va tarde', () => {
      const s = slot('in_progress', 60 * MIN, { estimatedEndAt: at(-1) })
      expect(deriveSlotDisplayState(s, NOW)).toBe('delayed_end')
    })
    it('now === estimatedEndAt + grace sigue tarde (borde)', () => {
      const s = slot('in_progress', 0, { estimatedEndAt: at(-GRACE) })
      expect(deriveSlotDisplayState(s, NOW)).toBe('delayed_end')
    })
    it('pasado estimatedEndAt + grace queda sin registrar', () => {
      const s = slot('in_progress', 0, { estimatedEndAt: at(-GRACE - 1) })
      expect(deriveSlotDisplayState(s, NOW)).toBe('stale')
    })
    it('sin estimatedEndAt usa targetTime para la gracia y nunca va tarde', () => {
      expect(deriveSlotDisplayState(slot('in_progress', -GRACE), NOW)).toBe('in_progress')
      expect(deriveSlotDisplayState(slot('in_progress', -GRACE - 1), NOW)).toBe('stale')
    })
  })

  it('done y skipped no cambian con la hora', () => {
    expect(deriveSlotDisplayState(slot('done', -10 * GRACE), NOW)).toBe('done')
    expect(deriveSlotDisplayState(slot('skipped', 10 * GRACE), NOW)).toBe('skipped')
  })

  it('slot sin startBy ni estimatedEndAt', () => {
    expect(deriveSlotDisplayState(slot('planned', 10 * MIN), NOW)).toBe('planned')
    expect(deriveSlotDisplayState(slot('in_progress', 10 * MIN), NOW)).toBe('in_progress')
  })
})

describe('pickProtagonist', () => {
  it('una comida en preparación gana a una planeada más temprano', () => {
    const early = slot('planned', 10 * MIN)
    const cooking = slot('in_progress', 60 * MIN)
    expect(pickProtagonist([early, cooking], NOW)).toBe(cooking)
  })
  it('entre varias en preparación gana la de menor targetTime', () => {
    const late = slot('in_progress', 90 * MIN)
    const delayed = slot('in_progress', 30 * MIN, { estimatedEndAt: at(-5 * MIN) })
    expect(pickProtagonist([late, delayed], NOW)).toBe(delayed)
  })
  it('sin nada en preparación gana el candidato más temprano', () => {
    const later = slot('planned', 120 * MIN)
    const earlier = slot('unplanned', 20 * MIN)
    expect(pickProtagonist([later, earlier], NOW)).toBe(earlier)
  })
  it('todas listas devuelve null', () => {
    expect(pickProtagonist([slot('done', -60 * MIN), slot('skipped', 60 * MIN)], NOW)).toBeNull()
  })
  it('un slot stale nunca es protagonista', () => {
    const stale = slot('unplanned', -GRACE - 1)
    const next = slot('planned', 60 * MIN)
    expect(pickProtagonist([stale, next], NOW)).toBe(next)
    expect(pickProtagonist([stale], NOW)).toBeNull()
  })
  it('lista vacía devuelve null', () => {
    expect(pickProtagonist([], NOW)).toBeNull()
  })
})

describe('groupSlots', () => {
  it('separa protagonista, siguientes y pasadas ordenadas por targetTime', () => {
    const done = slot('done', -300 * MIN)
    const stale = slot('unplanned', -GRACE - 1)
    const cooking = slot('in_progress', 30 * MIN)
    const dinner = slot('unplanned', 300 * MIN)
    const snack = slot('planned', 120 * MIN)
    const groups = groupSlots([dinner, stale, cooking, done, snack], NOW)
    expect(groups.protagonist).toBe(cooking)
    expect(groups.upcoming).toEqual([snack, dinner])
    expect(groups.past).toEqual([done, stale])
  })
})

describe('carouselSlots', () => {
  it('empieza por el protagonista y nunca lo repite', () => {
    const early = slot('planned', 10 * MIN)
    const cooking = slot('in_progress', 60 * MIN)
    const result = carouselSlots([early, cooking], NOW)
    expect(result).toEqual([cooking, early])
    expect(new Set(result.map((s) => s.id)).size).toBe(result.length)
  })
  it(`respeta el máximo de ${CAROUSEL_MAX_SLIDES}`, () => {
    const slots = [1, 2, 3, 4, 5, 6].map((n) => slot('planned', n * 30 * MIN))
    expect(carouselSlots(slots, NOW)).toHaveLength(CAROUSEL_MAX_SLIDES)
  })
  it('excluye done, skipped y stale', () => {
    const keep = slot('planned', 60 * MIN)
    const result = carouselSlots(
      [slot('done', 30 * MIN), slot('skipped', 40 * MIN), slot('planned', -GRACE - 1), keep],
      NOW,
    )
    expect(result).toEqual([keep])
  })
  it('sin protagonista devuelve lista vacía', () => {
    expect(carouselSlots([slot('done', 0)], NOW)).toEqual([])
  })
})

describe('buildMockSlots', () => {
  // Cada escenario se lee a su hora de referencia, en el día de NOW
  type Scenario = Parameters<typeof buildMockSlots>[0]
  const clock = (scenario: Scenario): Date => mockScenarioNow(scenario, NOW)
  const ids = (scenario: Scenario): string[] =>
    carouselSlots(buildMockSlots(scenario, clock(scenario)).slots, clock(scenario)).map((s) => s.id)
  const states = (scenario: Scenario): string[] =>
    buildMockSlots(scenario, clock(scenario)).slots.map((s) =>
      deriveSlotDisplayState(s, clock(scenario)),
    )

  it('cada escenario trae 3 slots base y el personalizado de nombre largo', () => {
    for (const scenario of HOME_MOCK_SCENARIOS) {
      const { slots } = buildMockSlots(scenario, NOW)
      expect(slots.filter((s) => s.kind === 'base')).toHaveLength(3)
      expect(slots.some((s) => s.kind === 'custom' && s.label === 'Lonche de media tarde')).toBe(
        true,
      )
    }
  })
  it('solo guarda estados persistidos', () => {
    const persisted: SlotStatus[] = ['unplanned', 'planned', 'in_progress', 'done', 'skipped']
    for (const scenario of HOME_MOCK_SCENARIOS) {
      for (const s of buildMockSlots(scenario, NOW).slots) expect(persisted).toContain(s.status)
    }
  })
  it('los estados de cada escenario son deterministas a su hora de referencia', () => {
    expect(ids('in_progress')[0]).toBe(MOCK_SLOT_IDS.lunch)
    for (const scenario of [
      'critical_alert',
      'next_meal_alert',
      'warning_escalates',
      'mixed',
    ] as const) {
      expect(states(scenario)).toEqual(['done', 'in_progress', 'planned', 'unplanned'])
    }
    expect(states('delayed')).toEqual(['done', 'delayed_end', 'delayed_start', 'planned'])
    expect(states('stale')).toEqual(['stale', 'stale', 'planned', 'unplanned'])
    expect(ids('all_done')).toEqual([])
  })
  it('las horas son fijas: la comida es a las 2:00 pm sin importar now', () => {
    const lunchAt = (now: Date) =>
      new Date(buildMockSlots('in_progress', now).slots[1]?.targetTime ?? '')
    for (const now of [new Date(2026, 10, 9, 7, 3), new Date(2026, 10, 9, 22, 41)]) {
      expect([lunchAt(now).getHours(), lunchAt(now).getMinutes()]).toEqual([14, 0])
    }
  })
  it('cubre las cuatro fuentes de sugerencia y el stack de 4 miembros', () => {
    const all = HOME_MOCK_SCENARIOS.flatMap((scenario) => buildMockSlots(scenario, NOW).slots)
    const sources = new Set(all.map((s) => s.suggestion?.source).filter(Boolean))
    expect(sources).toEqual(
      new Set(['favorite', 'unassigned_ingredients', 'popular', 'most_cooked']),
    )
    expect(all.some((s) => s.members.length === 4)).toBe(true)
    expect(all.some((s) => s.status === 'unplanned' && s.members.length === 0)).toBe(true)
  })
})
