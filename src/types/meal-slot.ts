// Contrato de GET /api/home/slots (flag home.mealSlots).

export type MealSlotKind = 'base' | 'custom'
export type BaseMealType = 'breakfast' | 'lunch' | 'dinner'

// Persistidos
export type SlotStatus = 'unplanned' | 'planned' | 'in_progress' | 'done' | 'skipped'

// Derivados con la hora. NUNCA se guardan ni vienen del backend
export type SlotDisplayState =
  | 'unplanned'
  | 'planned'
  | 'in_progress'
  | 'delayed_start'
  | 'delayed_end'
  | 'stale'
  | 'done'
  | 'skipped'

export type AlertSeverity = 'info' | 'warning' | 'critical'
// most_cooked: la que más se ha cocinado en esta comida ("La de siempre")
export type SuggestionSource = 'favorite' | 'unassigned_ingredients' | 'popular' | 'most_cooked'

export interface SlotMember {
  userId: string
  name: string
  initial: string
  isCurrentUser: boolean
  assignedSteps: number
}

export interface SlotSuggestion {
  recipeId: string
  name: string
  estimatedTime: number // minutos
  source: SuggestionSource
  readyToCook: boolean
  missingIngredients?: string[]
  // Ingredientes principales de la receta sugerida. Con readyToCook la tarjeta
  // dice "Tienes {ingredientes}". Propuesta para el back (ver RESUMEN §6.1).
  keyIngredients?: string[]
  // Pasos de la receta. Con stepCount <= QUICK_RECIPE_MAX_STEPS la acción
  // principal es "Ya lo comí". Propuesta para el back (ver RESUMEN §6.1).
  stepCount?: number
}

export interface MealSlot {
  id: string
  kind: MealSlotKind
  baseType?: BaseMealType // solo si kind = 'base'
  label: string // ya resuelto por el backend
  targetTime: string // ISO 8601 con offset
  status: SlotStatus
  recipe?: { id: string; name: string }
  startBy?: string
  startedAt?: string
  estimatedEndAt?: string
  progress?: number // 0-100, ponderado por duración
  lastUpdatedAt?: string
  members: SlotMember[]
  suggestion?: SlotSuggestion | null
}

export interface HomeSlotsResponse {
  date: string
  slots: MealSlot[]
}

// Acción del CTA de una tarjeta. mark-eaten guarda la comida como hecha
// (PATCH /api/home/slots/:id); las demás por ahora emiten y navegan al placeholder.
export type SlotAction = 'start' | 'continue' | 'use-suggestion' | 'choose' | 'mark-eaten'

// Cuerpo de PATCH /api/home/slots/:id. Por ahora solo se puede marcar como hecha.
export interface SlotStatusUpdate {
  status: 'done'
}

// Escenarios de los mocks de slots + avisos (solo test, ver src/mocks/home-slots.mock.ts)
export type HomeMockScenario =
  | 'in_progress'
  | 'unplanned'
  | 'delayed'
  | 'stale'
  | 'all_done'
  | 'critical_alert'
  | 'next_meal_alert'
  | 'warning_escalates'
  | 'mixed'
  | 'breakfast_unplanned'
  | 'brunch_custom'
