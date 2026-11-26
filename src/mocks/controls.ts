import 'src/mocks/sentinel'
import type { MockControls, MockMealOption } from 'src/utils/mock-controls'
import { MEAL_SCRIPT_IDS, type MealScriptId } from 'src/mocks/meal-scripts'
import { DAY_PRESET_IDS, DAY_PRESETS, TEMPORARY_MEALS, mealsOf } from 'src/mocks/home-slots.mock'
import {
  activeMockPlan,
  activeMockPreset,
  setMealScript,
  setMockPreset,
  setTemporaryMeal,
} from 'src/mocks/scenario'

// Controles del día de los mocks que boot/msw.ts registra para el DevPanel
// (src/utils/mock-controls.ts)

export const MEAL_SCRIPT_LABELS: Record<MealScriptId, string> = {
  unplanned: 'Sin planear (con sugerencia)',
  ready_solo: 'Lista, una persona',
  ready_shared: 'Lista, varias personas',
  delayed: 'Con retraso',
  missing_ingredient: 'Falta un ingrediente',
  in_progress_solo: 'Empezada, una persona',
  in_progress_shared: 'Empezada, varias personas',
  done: 'Hecha',
  ingredient_at_risk: 'Ingrediente en riesgo',
  skipped_ate_out: 'Comió fuera',
  prepped_partial: 'Adelantada en parte',
  prepared_fridge: 'Preparada, en refri',
  prepared_frozen: 'Preparada, congelada',
}

const TEMPORARY_IDS = new Set(TEMPORARY_MEALS.map((meal) => meal.id))

const asScript = (id: string): MealScriptId | undefined =>
  MEAL_SCRIPT_IDS.find((candidate) => candidate === id)

export const mockDayControls: MockControls = {
  presets: DAY_PRESET_IDS.map((id) => ({ id, clock: DAY_PRESETS[id].clock })),
  scripts: MEAL_SCRIPT_IDS.map((id) => ({ id, label: MEAL_SCRIPT_LABELS[id] })),
  temporaryMeals: TEMPORARY_MEALS.map(
    (meal): MockMealOption => ({
      slotId: meal.id,
      label: meal.label,
      clock: meal.clock,
      temporary: true,
    }),
  ),
  activePreset: activeMockPreset,
  setPreset: (id) => {
    const preset = DAY_PRESET_IDS.find((candidate) => candidate === id)
    if (preset) setMockPreset(preset)
  },
  meals: () => {
    const plan = activeMockPlan()
    return mealsOf(plan)
      .map((meal) => ({
        slotId: meal.id,
        label: meal.label,
        clock: meal.clock,
        temporary: TEMPORARY_IDS.has(meal.id),
        scriptId: plan[meal.id] ?? 'unplanned',
      }))
      .sort((a, b) => a.clock.localeCompare(b.clock))
  },
  setMealScript: (slotId, scriptId) => {
    const script = asScript(scriptId)
    if (script) setMealScript(slotId, script)
  },
  setTemporaryMeal,
}
