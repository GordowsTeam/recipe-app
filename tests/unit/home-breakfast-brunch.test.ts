import './helpers/quasar'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { MealSlot, SlotSuggestion, SuggestionSource } from 'src/types/meal-slot'
import {
  buildMockSlots,
  MOCK_SCENARIO_CLOCK,
  MOCK_SLOT_IDS,
  mockScenarioNow,
} from 'src/mocks/home-slots.mock'
import { mockMyRecipes } from 'src/mocks/handlers/recipe.handler'
import { carouselSlots, deriveSlotDisplayState } from 'src/utils/meal-slots'
import { isQuickSuggestion, markSlotEaten } from 'src/utils/slot-updates'
import { formatList } from 'src/utils/format'
import { QUICK_RECIPE_MAX_STEPS } from 'src/config/meal-slots'
import MealSlotHero from 'src/components/home/MealSlotHero.vue'

const DAY = new Date(2026, 10, 9, 12, 0)

function scenarioAt(scenario: 'breakfast_unplanned' | 'brunch_custom') {
  const now = mockScenarioNow(scenario, DAY)
  const { slots } = buildMockSlots(scenario, now)
  return { now, slots }
}

function hero(mealSlot: MealSlot, now: Date) {
  return mount(MealSlotHero, {
    props: {
      mealSlot,
      displayState: deriveSlotDisplayState(mealSlot, now),
      alertSummary: null,
      now,
    },
  })
}

describe('escenario breakfast_unplanned (7:30 am)', () => {
  it('su hora sugerida es 07:30', () => {
    expect(MOCK_SCENARIO_CLOCK.breakfast_unplanned).toBe('07:30')
  })

  it('el carrusel arranca en el desayuno sin planear, con una sugerencia', () => {
    const { now, slots } = scenarioAt('breakfast_unplanned')
    const [first] = carouselSlots(slots, now)
    expect(first?.id).toBe(MOCK_SLOT_IDS.breakfast)
    expect(first && deriveSlotDisplayState(first, now)).toBe('unplanned')
    expect(first?.suggestion?.source).toBe('most_cooked')
  })

  it('la tarjeta muestra "La de siempre" y "Usar esta sugerencia"', () => {
    const { now, slots } = scenarioAt('breakfast_unplanned')
    const breakfast = slots.find((s) => s.id === MOCK_SLOT_IDS.breakfast)
    if (!breakfast) throw new Error('sin desayuno')
    const text = hero(breakfast, now).text()
    expect(text).toContain('Desayuno · 8:00 am')
    expect(text).toContain('La de siempre')
    expect(text).toContain('Huevos a la mexicana')
    expect(text).toContain('Usar esta sugerencia')
    expect(text).toContain('Ver otras opciones')
    expect(text).not.toContain('Ya lo comí')
  })
})

describe('escenario brunch_custom (10:45 am)', () => {
  it('su hora sugerida es 10:45', () => {
    expect(MOCK_SCENARIO_CLOCK.brunch_custom).toBe('10:45')
  })

  it('el Brunch (11:00, personalizado) queda entre el desayuno y la comida', () => {
    const { slots } = scenarioAt('brunch_custom')
    const byTime = [...slots].sort(
      (a, b) => new Date(a.targetTime).getTime() - new Date(b.targetTime).getTime(),
    )
    expect(byTime.slice(0, 3).map((s) => s.id)).toEqual([
      MOCK_SLOT_IDS.breakfast,
      MOCK_SLOT_IDS.brunch,
      MOCK_SLOT_IDS.lunch,
    ])
    const brunch = slots.find((s) => s.id === MOCK_SLOT_IDS.brunch)
    expect(brunch).toMatchObject({ kind: 'custom', label: 'Brunch', status: 'unplanned' })
  })

  it('en el carrusel el desayuno ya pasó: arranca en el Brunch y sigue la comida', () => {
    const { now, slots } = scenarioAt('brunch_custom')
    expect(carouselSlots(slots, now).map((s) => s.id)).toEqual([
      MOCK_SLOT_IDS.brunch,
      MOCK_SLOT_IDS.lunch,
      MOCK_SLOT_IDS.snack,
      MOCK_SLOT_IDS.dinner,
    ])
  })

  it('la sugerencia es "Yogurt con granola" de "Mis recetas": 2 ingredientes y 1 paso', () => {
    const { slots } = scenarioAt('brunch_custom')
    const suggestion = slots.find((s) => s.id === MOCK_SLOT_IDS.brunch)?.suggestion
    expect(suggestion).toMatchObject({
      name: 'Yogurt con granola',
      source: 'unassigned_ingredients',
      estimatedTime: 5,
      readyToCook: true,
      keyIngredients: ['granola', 'yogurt'],
      stepCount: 1,
    })
    const recipe = mockMyRecipes.find((r) => r.id === suggestion?.recipeId)
    expect(recipe?.name).toBe('Yogurt con granola')
    expect(recipe?.ingredients.map((i) => i.food).sort()).toEqual(['granola', 'yogurt'])
    expect(recipe?.directions.map((d) => d.instructionText)).toEqual(['Mezclar al gusto.'])
    expect(recipe?.mealTypes).toEqual([])
  })

  it('la tarjeta dice "Tienes granola y yogurt" con "Ya lo comí" y "Ver una de mis favoritas"', () => {
    const { now, slots } = scenarioAt('brunch_custom')
    const brunch = slots.find((s) => s.id === MOCK_SLOT_IDS.brunch)
    if (!brunch) throw new Error('sin brunch')
    const wrapper = hero(brunch, now)
    const text = wrapper.text()
    expect(text).toContain('Brunch · 11:00 am')
    expect(text).toContain('Con lo que tienes')
    expect(text).toContain('Tienes granola y yogurt')
    expect(text).toContain('Ya lo comí')
    expect(text).toContain('Ver una de mis favoritas')
    expect(text).not.toContain('Usar esta sugerencia')
    // Sin estado "en preparación" ni avance
    expect(wrapper.find('.slot-progress').exists()).toBe(false)
    expect(text).not.toMatch(/\d+ ?%/)
  })

  it('"Ya lo comí" emite mark-eaten', async () => {
    const { now, slots } = scenarioAt('brunch_custom')
    const brunch = slots.find((s) => s.id === MOCK_SLOT_IDS.brunch)
    if (!brunch) throw new Error('sin brunch')
    const wrapper = hero(brunch, now)
    await wrapper.get('.meal-hero__cta').trigger('click')
    expect(wrapper.emitted('action')?.[0]).toEqual(['mark-eaten'])
  })
})

describe('MealSlotHero: etiqueta de cada origen de sugerencia', () => {
  const now = new Date(2026, 10, 9, 7, 0)
  const slot = (source: SuggestionSource): MealSlot => ({
    id: 's',
    kind: 'base',
    baseType: 'breakfast',
    label: 'Desayuno',
    targetTime: new Date(2026, 10, 9, 8, 0).toISOString(),
    status: 'unplanned',
    members: [],
    suggestion: { recipeId: 'r', name: 'Algo', estimatedTime: 10, source, readyToCook: true },
  })

  it.each([
    ['favorite', 'Tu favorita'],
    ['unassigned_ingredients', 'Con lo que tienes'],
    ['popular', 'Popular'],
    ['most_cooked', 'La de siempre'],
  ] as const)('%s → "%s"', (source, label) => {
    expect(hero(slot(source), now).get('.meal-hero__source').text()).toBe(label)
  })
})

describe('"Tienes …" y receta rápida', () => {
  const now = new Date(2026, 10, 9, 10, 45)
  const brunch = (suggestion: Partial<SlotSuggestion>): MealSlot => ({
    id: 'b',
    kind: 'custom',
    label: 'Brunch',
    targetTime: new Date(2026, 10, 9, 11, 0).toISOString(),
    status: 'unplanned',
    members: [],
    suggestion: {
      recipeId: 'r',
      name: 'Yogurt con granola',
      estimatedTime: 5,
      source: 'unassigned_ingredients',
      readyToCook: true,
      ...suggestion,
    },
  })

  it('sin readyToCook no dice "Tienes"', () => {
    const text = hero(brunch({ readyToCook: false, keyIngredients: ['granola'] }), now).text()
    expect(text).not.toContain('Tienes')
  })

  it('sin keyIngredients no dice "Tienes" ni cambia la acción secundaria', () => {
    const text = hero(brunch({}), now).text()
    expect(text).not.toContain('Tienes')
    expect(text).toContain('Ver otras opciones')
  })

  it(`"Ya lo comí" solo con stepCount <= ${QUICK_RECIPE_MAX_STEPS}`, () => {
    expect(isQuickSuggestion(brunch({ stepCount: 0 }))).toBe(true)
    expect(isQuickSuggestion(brunch({ stepCount: QUICK_RECIPE_MAX_STEPS }))).toBe(true)
    expect(isQuickSuggestion(brunch({ stepCount: QUICK_RECIPE_MAX_STEPS + 1 }))).toBe(false)
    expect(isQuickSuggestion(brunch({}))).toBe(false)
    expect(hero(brunch({ stepCount: 3 }), now).text()).toContain('Usar esta sugerencia')
  })

  it('formatList arma la lista en español', () => {
    expect(formatList(['granola'])).toBe('granola')
    expect(formatList(['granola', 'yogurt'])).toBe('granola y yogurt')
    expect(formatList(['granola', 'yogurt', 'fresas'])).toBe('granola, yogurt y fresas')
  })
})

describe('markSlotEaten', () => {
  it('deja la comida en done con la receta de la sugerencia y sin sugerencia', () => {
    const { slots } = scenarioAt('brunch_custom')
    const response = { date: '2026-11-09', slots }
    const updated = markSlotEaten(response, MOCK_SLOT_IDS.brunch)
    const brunch = updated.slots.find((s) => s.id === MOCK_SLOT_IDS.brunch)
    expect(brunch).toMatchObject({
      status: 'done',
      recipe: { id: 'recipe-3', name: 'Yogurt con granola' },
      suggestion: null,
    })
    // No muta la respuesta original ni toca los demás slots
    expect(slots.find((s) => s.id === MOCK_SLOT_IDS.brunch)?.status).toBe('unplanned')
    expect(updated.slots.filter((s) => s.id !== MOCK_SLOT_IDS.brunch)).toEqual(
      slots.filter((s) => s.id !== MOCK_SLOT_IDS.brunch),
    )
  })

  it('un slot que no existe deja la respuesta igual', () => {
    const response = { date: '2026-11-09', slots: scenarioAt('brunch_custom').slots }
    expect(markSlotEaten(response, 'no-existe')).toBe(response)
  })
})
