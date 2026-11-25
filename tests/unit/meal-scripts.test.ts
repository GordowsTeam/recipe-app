import { afterEach, describe, expect, it } from 'vitest'
import type { SlotDisplayState, SlotStatus } from 'src/types/meal-slot'
import { CAROUSEL_MAX_SLIDES } from 'src/config/meal-slots'
import { MEAL_SCRIPT_IDS, MEAL_SCRIPTS, type MealScriptId } from 'src/mocks/meal-scripts'
import {
  atClock,
  buildMockDay,
  DAY_MEALS,
  DAY_PRESET_IDS,
  DAY_PRESETS,
  MOCK_SLOT_IDS,
  markMockSlotDone,
  mealsOf,
  presetNow,
  resetMockSlotUpdates,
  resolveMeal,
  TEMPORARY_MEALS,
  type DayPlan,
} from 'src/mocks/home-slots.mock'
import { carouselSlots, deriveSlotDisplayState, isActionable } from 'src/utils/meal-slots'
import { buildStripItems, cardAlertSlotIds, partitionAlerts, severityOf } from 'src/utils/alerts'

// Lunes 9 de noviembre de 2026; el domingo anterior es el 8
const DAY = new Date(2026, 10, 9, 12, 0)
const lunchMeal = DAY_MEALS.find((m) => m.id === MOCK_SLOT_IDS.lunch)!
const LUNCH_T = atClock(DAY, lunchMeal.clock) // 14:00
const fromLunch = (min: number): Date => new Date(LUNCH_T.getTime() + min * 60_000)

function lunchAt(script: MealScriptId, offsetMin: number) {
  const now = fromLunch(offsetMin)
  const resolved = resolveMeal(lunchMeal, script, now)
  return { ...resolved, now, display: deriveSlotDisplayState(resolved.slot, now) }
}

afterEach(() => resetMockSlotUpdates())

// --- Cada guion antes, durante y después -------------------------------------

type Moment = [offsetMin: number, status: SlotStatus, display: SlotDisplayState]

// Comida a las 2:00 pm; offsets en minutos respecto a T
const TIMELINE: Record<MealScriptId, [before: Moment, during: Moment, after: Moment]> = {
  unplanned: [
    [-240, 'unplanned', 'unplanned'],
    [-10, 'unplanned', 'unplanned'],
    [120, 'unplanned', 'stale'],
  ],
  ready_solo: [
    [-60, 'planned', 'planned'],
    [-20, 'in_progress', 'in_progress'],
    [30, 'done', 'done'],
  ],
  ready_shared: [
    [-90, 'planned', 'planned'],
    [-30, 'in_progress', 'in_progress'],
    [30, 'done', 'done'],
  ],
  delayed: [
    [-60, 'planned', 'planned'],
    [-20, 'planned', 'delayed_start'],
    [120, 'planned', 'stale'],
  ],
  missing_ingredient: [
    [-240, 'planned', 'planned'],
    [-20, 'planned', 'delayed_start'],
    [120, 'planned', 'stale'],
  ],
  in_progress_solo: [
    [-60, 'planned', 'planned'],
    [-25, 'in_progress', 'in_progress'],
    [10, 'done', 'done'],
  ],
  in_progress_shared: [
    [-60, 'planned', 'planned'],
    [-25, 'in_progress', 'in_progress'],
    [10, 'done', 'done'],
  ],
  done: [
    [-90, 'planned', 'planned'],
    [-30, 'in_progress', 'in_progress'],
    [0, 'done', 'done'],
  ],
  ingredient_at_risk: [
    [-60, 'planned', 'planned'],
    [-20, 'in_progress', 'in_progress'],
    [20, 'done', 'done'],
  ],
  skipped_ate_out: [
    [-60, 'planned', 'planned'],
    [-20, 'skipped', 'skipped'],
    [60, 'skipped', 'skipped'],
  ],
  prepped_partial: [
    [-30, 'planned', 'planned'],
    [-10, 'in_progress', 'in_progress'],
    [10, 'done', 'done'],
  ],
  prepared_fridge: [
    [-20, 'planned', 'planned'],
    [-5, 'in_progress', 'in_progress'],
    [5, 'done', 'done'],
  ],
  prepared_frozen: [
    [-120, 'planned', 'planned'],
    [-5, 'planned', 'delayed_start'],
    [120, 'planned', 'stale'],
  ],
}

describe.each(MEAL_SCRIPT_IDS.map((id) => [id, TIMELINE[id]] as const))(
  'guion %s (Comida, 2:00 pm)',
  (script, moments) => {
    it.each(
      moments.map(([offset, status, display], i) => ({
        when: ['antes', 'durante', 'después'][i],
        offset,
        status,
        display,
      })),
    )('$when (T$offset min): $status / $display', ({ offset, status, display }) => {
      const resolved = lunchAt(script, offset)
      expect(resolved.slot.status).toBe(status)
      expect(resolved.display).toBe(display)
    })
  },
)

describe('detalle de los guiones', () => {
  it('unplanned: sugerencia de su comida (Brunch → Yogurt con granola)', () => {
    const brunch = DAY_MEALS.find((m) => m.id === MOCK_SLOT_IDS.brunch)!
    const { slot } = resolveMeal(brunch, 'unplanned', atClock(DAY, '10:00'))
    expect(slot.recipe).toBeUndefined()
    expect(slot.suggestion).toMatchObject({
      recipeId: 'recipe-3',
      name: 'Yogurt con granola',
      source: 'unassigned_ingredients',
      stepCount: 1,
      keyIngredients: ['granola', 'yogurt'],
      readyToCook: true,
    })
    const sources = DAY_MEALS.map(
      (meal) => resolveMeal(meal, 'unplanned', atClock(DAY, '00:01')).slot.suggestion?.source,
    )
    expect(sources).toEqual([
      'most_cooked',
      'unassigned_ingredients',
      'unassigned_ingredients',
      'favorite',
    ])
  })

  it('el avance es lineal entre el inicio y el fin estimado, sin guardarse fijo', () => {
    // in_progress_solo: 50 min, empieza T-50, fin estimado T
    expect(lunchAt('in_progress_solo', -50).slot.progress).toBe(0)
    expect(lunchAt('in_progress_solo', -25).slot.progress).toBe(50)
    expect(lunchAt('in_progress_solo', 2).slot.progress).toBe(100)
    expect(lunchAt('in_progress_solo', 2).display).toBe('delayed_end')
  })

  it('ready_shared reparte los pasos entre 3 y el avance de cada uno crece con la hora', () => {
    const { slot } = lunchAt('ready_shared', -30)
    expect(slot.members.map((m) => [m.name, m.assignedSteps])).toEqual([
      ['Cass', 3],
      ['Adrián', 2],
      ['Alejandra Montserrat', 1],
    ])
    expect(slot.members.every((m) => (m.doneSteps ?? 0) <= m.assignedSteps)).toBe(true)
    expect(lunchAt('ready_shared', 30).slot.members.map((m) => m.doneSteps)).toEqual([3, 2, 1])
  })

  it('delayed: 4 avisos desde T-90; "Falta …" escala por su dueAt (T-40)', () => {
    expect(lunchAt('delayed', -100).alerts).toHaveLength(0)
    const { alerts, now } = lunchAt('delayed', -60)
    expect(alerts.map((a) => a.title)).toEqual([
      'Pollo sin comprobar si está descongelado',
      'Verduras sin limpiar',
      'Falta crema: Adrián iba a comprarlo',
      'Alejandra no ha llegado',
    ])
    expect(alerts.every((a) => a.slotId === MOCK_SLOT_IDS.lunch)).toBe(true)
    const missing = alerts.find((a) => a.title.startsWith('Falta'))!
    expect(severityOf(missing, now)).toBe('critical') // a 20 min de su hora límite
    expect(lunchAt('delayed', -20).slot.startedAt).toBeUndefined()
  })

  it('missing_ingredient: visible desde T-3h, warning y luego critical; nunca empieza', () => {
    expect(lunchAt('missing_ingredient', -200).alerts).toHaveLength(0)
    const early = lunchAt('missing_ingredient', -180)
    expect(early.alerts[0]?.title).toBe('Falta comprar crema antes de las 1:20 pm')
    expect(severityOf(early.alerts[0]!, early.now)).toBe('warning')
    const late = lunchAt('missing_ingredient', -150)
    expect(severityOf(late.alerts[0]!, late.now)).toBe('critical')
    expect(lunchAt('missing_ingredient', 60).occurred.startedAt).toBeUndefined()
  })

  it('in_progress_shared: el aviso del pollo aparece al empezar', () => {
    expect(lunchAt('in_progress_shared', -55).alerts).toHaveLength(0)
    expect(lunchAt('in_progress_shared', -50).alerts.map((a) => a.title)).toEqual([
      'Adrián confirmó que el pollo está descongelado',
    ])
  })

  it('ingredient_at_risk: la jícama se ve desde el inicio del día y escala a T-3h', () => {
    const atRisk = (hhmm: string) => {
      const now = atClock(DAY, hhmm)
      const { alerts } = resolveMeal(lunchMeal, 'ingredient_at_risk', now)
      return { alerts, now }
    }
    const midnight = atRisk('00:00')
    expect(midnight.alerts.map((a) => a.title)).toEqual(['La jícama lleva 14 días'])
    expect(severityOf(midnight.alerts[0]!, midnight.now)).toBe('warning')
    const late = atRisk('11:30') // dueAt 1:00 pm, a menos de 2 h
    expect(severityOf(late.alerts[0]!, late.now)).toBe('critical')
    // Al quedar hecha, el aviso se va
    expect(atRisk('14:30').alerts).toHaveLength(0)
  })

  it('skipped_ate_out: motivo, lugar y aviso para la casa desde skippedAt', () => {
    expect(lunchAt('skipped_ate_out', -35).alerts).toHaveLength(0)
    const { slot, alerts } = lunchAt('skipped_ate_out', -20)
    expect(slot).toMatchObject({ skipReason: 'ate_out', outOfHome: { place: 'Fonda' } })
    expect(alerts.map((a) => [a.title, a.severity])).toEqual([
      ['Adrián comió fuera; se liberaron los ingredientes', 'info'],
    ])
    expect(lunchAt('skipped_ate_out', -60).slot.skipReason).toBeUndefined()
  })

  it('prepped_partial: lo adelantado la noche anterior se ve antes de empezar', () => {
    const before = lunchAt('prepped_partial', -60)
    expect(before.slot.progress).toBe(50)
    expect(before.slot.members[0]).toMatchObject({ name: 'Cass', assignedSteps: 4, doneSteps: 2 })
    expect(before.slot.preparedAhead).toEqual({
      kind: 'partial',
      preparedAt: '2026-11-08T21:00:00' + before.slot.targetTime.slice(19),
      preparedBy: 'u1',
    })
    // Quedan 20 min: empieza T-20 y termina T
    expect(before.slot.startBy?.slice(11, 16)).toBe('13:40')
    expect(lunchAt('prepped_partial', -10).slot.progress).toBe(75)
  })

  it('prepared_fridge: calentar, un paso de 10 min, preparada el domingo', () => {
    const { slot } = lunchAt('prepared_fridge', -60)
    expect(slot.recipe?.name).toBe('Calentar enchiladas poblanas (preparadas el domingo)')
    expect(slot.preparedAhead).toMatchObject({ kind: 'full', storage: 'fridge' })
    expect(slot.preparedAhead?.preparedAt.slice(0, 10)).toBe('2026-11-08')
    expect(slot.startBy?.slice(11, 16)).toBe('13:50')
  })

  it('prepared_frozen: "Saca … del congelador" desde T-24h y "No se descongeló" desde T-60', () => {
    const dinner = DAY_MEALS.find((m) => m.id === MOCK_SLOT_IDS.dinner)!
    const frozen = (hhmm: string) => {
      const now = atClock(DAY, hhmm)
      return { now, ...resolveMeal(dinner, 'prepared_frozen', now) }
    }
    const morning = frozen('09:00') // dueAt 12:30 pm, a 3 h 30 min
    expect(morning.alerts.map((a) => a.title)).toEqual(['Saca el caldo de res del congelador'])
    expect(severityOf(morning.alerts[0]!, morning.now)).toBe('warning')
    const noon = frozen('11:00')
    expect(severityOf(noon.alerts[0]!, noon.now)).toBe('critical')
    const late = frozen('19:45')
    expect(late.alerts.map((a) => [a.title, a.severity])).toEqual([
      ['No se descongeló a tiempo', 'critical'],
    ])
    expect(late.occurred.startedAt).toBeUndefined()
    expect(late.slot.preparedAhead?.storage).toBe('frozen')
  })
})

// --- "Ya lo comí" como evento en memoria --------------------------------------

describe('"Ya lo comí" (doneAt en memoria)', () => {
  const plan = DAY_PRESETS.dia_normal.plan
  const brunchAt = (hhmm: string) =>
    buildMockDay(plan, atClock(DAY, hhmm)).response.slots.find((s) => s.id === MOCK_SLOT_IDS.brunch)

  it('registra doneAt = now; el GET siguiente devuelve la comida hecha', () => {
    const updated = markMockSlotDone(plan, MOCK_SLOT_IDS.brunch, atClock(DAY, '10:45'))
    expect(updated).toMatchObject({
      status: 'done',
      recipe: { id: 'recipe-3', name: 'Yogurt con granola' },
      suggestion: null,
    })
    expect(brunchAt('10:50')?.status).toBe('done')
  })

  it('si la hora simulada vuelve a antes de ese doneAt, se ignora', () => {
    markMockSlotDone(plan, MOCK_SLOT_IDS.brunch, atClock(DAY, '10:45'))
    expect(brunchAt('10:30')?.status).toBe('unplanned')
  })

  it('una comida que no está en el plan devuelve null', () => {
    expect(markMockSlotDone(plan, MOCK_SLOT_IDS.snack, atClock(DAY, '10:45'))).toBeNull()
  })
})

// --- Día base y presets -------------------------------------------------------

describe('día base y presets', () => {
  it.each(DAY_PRESET_IDS)('%s: las 4 comidas del día base a sus horas', (preset) => {
    const { slots } = buildMockDay(DAY_PRESETS[preset].plan, DAY).response
    const base = slots.filter((s) => s.id !== MOCK_SLOT_IDS.snack)
    expect(base.map((s) => [s.label, s.targetTime.slice(11, 16)])).toEqual([
      ['Desayuno', '08:00'],
      ['Brunch', '11:00'],
      ['Comida', '14:00'],
      ['Cena', '20:30'],
    ])
    expect(slots.find((s) => s.id === MOCK_SLOT_IDS.brunch)?.kind).toBe('custom')
  })

  it('solo dia_rescate agrega el Lonche (5 comidas) y el carrusel muestra máximo 4', () => {
    for (const preset of DAY_PRESET_IDS) {
      expect(mealsOf(DAY_PRESETS[preset].plan)).toHaveLength(preset === 'dia_rescate' ? 5 : 4)
    }
    const now = atClock(DAY, '07:00')
    const { slots } = buildMockDay(DAY_PRESETS.dia_rescate.plan, now).response
    expect(slots.find((s) => s.id === MOCK_SLOT_IDS.snack)?.label).toBe('Lonche')
    expect(carouselSlots(slots, now)).toHaveLength(CAROUSEL_MAX_SLIDES)
  })

  it('por defecto: las cuatro comidas sin planear', () => {
    const { slots } = buildMockDay(DAY_PRESETS.por_defecto.plan, DAY).response
    expect(slots.map((s) => s.status)).toEqual(['unplanned', 'unplanned', 'unplanned', 'unplanned'])
  })

  it('cada preset trae su hora sugerida', () => {
    expect(Object.fromEntries(DAY_PRESET_IDS.map((p) => [p, DAY_PRESETS[p].clock]))).toEqual({
      por_defecto: '07:30',
      dia_normal: '07:30',
      dia_desordenado: '13:30',
      dia_rescate: '12:30',
      dia_prep: '13:00',
    })
    expect(presetNow('dia_rescate', DAY).getHours()).toBe(12)
  })
})

describe('preset dia_normal', () => {
  const plan = DAY_PRESETS.dia_normal.plan
  const at = (hhmm: string) => {
    const now = atClock(DAY, hhmm)
    const day = buildMockDay(plan, now)
    return { now, ...day, slides: carouselSlots(day.response.slots, now) }
  }

  it('7:30 am: el carrusel arranca en el desayuno, en preparación', () => {
    const { slides, now } = at('07:30')
    expect(slides[0]?.id).toBe(MOCK_SLOT_IDS.breakfast)
    expect(slides[0] && deriveSlotDisplayState(slides[0], now)).toBe('in_progress')
  })

  it('8:30 am: el desayuno salió como hecho; la primera tarjeta es el Brunch con su sugerencia', () => {
    const { slides, response } = at('08:30')
    expect(response.slots.find((s) => s.id === MOCK_SLOT_IDS.breakfast)?.status).toBe('done')
    expect(slides.map((s) => s.id)).not.toContain(MOCK_SLOT_IDS.breakfast)
    expect(slides[0]).toMatchObject({
      id: MOCK_SLOT_IDS.brunch,
      status: 'unplanned',
      suggestion: { name: 'Yogurt con granola' },
    })
  })

  it('1:30 pm: la comida va con retraso y trae sus avisos en la tarjeta', () => {
    const { slides, alerts, now } = at('13:30')
    expect(slides[0]?.id).toBe(MOCK_SLOT_IDS.lunch)
    expect(slides[0] && deriveSlotDisplayState(slides[0], now)).toBe('delayed_start')
    const { bySlot } = partitionAlerts(alerts, cardAlertSlotIds(slides))
    expect(bySlot[MOCK_SLOT_IDS.lunch]).toHaveLength(4)
  })
})

// --- Invariantes sobre combinaciones aleatorias -------------------------------

// mulberry32: generador con semilla fija (sin dependencias)
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('invariantes (200 combinaciones de guiones y horas, semilla fija)', () => {
  const random = seeded(20261124)
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!
  const allMeals = [...DAY_MEALS, ...TEMPORARY_MEALS]

  const cases = Array.from({ length: 200 }, (_, i) => {
    const plan: Record<string, MealScriptId> = {}
    for (const meal of allMeals) {
      if (meal.id === MOCK_SLOT_IDS.snack && random() < 0.5) continue
      plan[meal.id] = pick(MEAL_SCRIPT_IDS)
    }
    const minute = Math.floor(random() * 24 * 60)
    const now = new Date(2026, 10, 9, Math.floor(minute / 60), minute % 60)
    // A veces "Ya lo comí" en alguna comida, antes o después de now
    const eaten =
      random() < 0.3
        ? {
            slotId: pick(mealsOf(plan)).id,
            at: new Date(now.getTime() + (random() - 0.5) * 6 * 3600_000),
          }
        : null
    return { i, plan: plan as DayPlan, now, eaten }
  })

  it.each(cases)('combinación $i', ({ plan, now, eaten }) => {
    resetMockSlotUpdates()
    if (eaten) markMockSlotDone(plan, eaten.slotId, eaten.at)
    const { response, alerts, meals } = buildMockDay(plan, now)
    const { slots } = response
    const t = now.getTime()
    const ms = (iso: string): number => new Date(iso).getTime()

    // Ningún evento ocurrido es posterior a now; un slot done tiene doneAt ≤ now
    for (const { slot, occurred } of meals) {
      for (const iso of Object.values(occurred)) expect(ms(iso)).toBeLessThanOrEqual(t)
      if (slot.startedAt) expect(ms(slot.startedAt)).toBeLessThanOrEqual(t)
      if (slot.lastUpdatedAt) expect(ms(slot.lastUpdatedAt)).toBeLessThanOrEqual(t)
      if (slot.status === 'done') {
        expect(occurred.doneAt).toBeDefined()
        expect(ms(occurred.doneAt!)).toBeLessThanOrEqual(t)
      }
      if (slot.progress !== undefined) {
        expect(slot.progress).toBeGreaterThanOrEqual(0)
        expect(slot.progress).toBeLessThanOrEqual(100)
      }
    }

    // El carrusel no muestra comidas pasadas y muestra máximo 4
    const slides = carouselSlots(slots, now)
    expect(slides.length).toBeLessThanOrEqual(CAROUSEL_MAX_SLIDES)
    for (const slide of slides) expect(isActionable(deriveSlotDisplayState(slide, now))).toBe(true)

    // Cada aviso aparece exactamente una vez entre tarjetas y bloque Avisos
    const { bySlot, general } = partitionAlerts(alerts, cardAlertSlotIds(slides))
    const stale = slots.filter((s) => deriveSlotDisplayState(s, now) === 'stale')
    const strip = buildStripItems(general, stale, now)
    const inCards = slides.flatMap((s) => (bySlot[s.id] ?? []).map((a) => a.id))
    const inStrip = strip.filter((item) => item.kind === 'alert').map((item) => item.id)
    expect([...inCards, ...inStrip].sort()).toEqual(alerts.map((a) => a.id).sort())
  })
})

// Regla de los guiones: un aviso sobre una persona nunca se refiere al usuario
// actual (Cass en los mocks). Se revisan todos los avisos, visibles o no.
describe('ningún aviso habla del usuario actual', () => {
  const CURRENT_USER = 'Cass'
  const cases = MEAL_SCRIPT_IDS.flatMap((script) =>
    [...DAY_MEALS, ...TEMPORARY_MEALS].map((meal) => ({ script, meal })),
  )

  it.each(cases)('$script en $meal.label', ({ script, meal }) => {
    const target = atClock(DAY, meal.clock)
    const { alerts, members } = MEAL_SCRIPTS[script]({ meal, target })
    const currentNames = new Set([
      CURRENT_USER,
      ...members.filter((m) => m.isCurrentUser).map((m) => m.name.split(' ')[0]!),
    ])
    for (const alert of alerts) {
      for (const name of currentNames) {
        expect(`${alert.title} ${alert.subtitle}`).not.toMatch(new RegExp(`\b${name}\b`))
      }
    }
  })
})
