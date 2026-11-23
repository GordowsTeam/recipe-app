import type { HomeSlotsResponse, MealSlot } from 'src/types/meal-slot'
import { QUICK_RECIPE_MAX_STEPS } from 'src/config/meal-slots'

// Cambios puros sobre los slots del Home (sin Vue, sin red). Los usan la
// actualización optimista de "Ya lo comí" y el handler MSW del PATCH.

// La comida queda hecha con la receta de la sugerencia (si no tenía receta) y sin
// sugerencia. No toca la lógica de estados: done es un estado persistido.
export function markSlotDone(slot: MealSlot): MealSlot {
  const { suggestion, ...rest } = slot
  const recipe =
    slot.recipe ?? (suggestion ? { id: suggestion.recipeId, name: suggestion.name } : undefined)
  return { ...rest, status: 'done', suggestion: null, ...(recipe && { recipe }) }
}

// Devuelve una respuesta nueva; si el slot no existe, la misma sin cambios
export function markSlotEaten(response: HomeSlotsResponse, slotId: string): HomeSlotsResponse {
  if (!response.slots.some((slot) => slot.id === slotId)) return response
  return {
    ...response,
    slots: response.slots.map((slot) => (slot.id === slotId ? markSlotDone(slot) : slot)),
  }
}

// Receta de uno o cero pasos: se come, no se prepara
export function isQuickSuggestion(slot: MealSlot): boolean {
  const steps = slot.suggestion?.stepCount
  return steps !== undefined && steps <= QUICK_RECIPE_MAX_STEPS
}
