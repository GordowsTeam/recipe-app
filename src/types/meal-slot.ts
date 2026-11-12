// Contrato de GET /api/home/slots (flag home.slotsV2).
// Convive con el MealSlot viejo de home.types.ts (GET /api/home/meals) hasta
// que slotsV2 llegue a producción y se retire el flujo viejo.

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
export type SuggestionSource = 'favorite' | 'unassigned_ingredients' | 'popular'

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

// Acción del CTA de una tarjeta. Por ahora solo emite y navega al placeholder.
export type SlotAction = 'start' | 'continue' | 'use-suggestion' | 'choose'

// Escenarios de los mocks de slots + avisos (solo test, ver src/mocks/home-slots.mock.ts)
export type HomeMockScenario =
  | 'in_progress'
  | 'unplanned'
  | 'delayed'
  | 'stale'
  | 'all_done'
  | 'critical_alert'
  | 'next_meal_alert'
