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
  // Pasos ya hechos de los asignados. Propuesta para el back (ver RESUMEN §6.2).
  doneSteps?: number
}

// Preparación anticipada: pasos adelantados (partial) o el platillo completo
// guardado (full). Propuesta para el back (ver RESUMEN §6.2).
export interface PreparedAhead {
  kind: 'partial' | 'full'
  storage?: 'fridge' | 'frozen' // solo con kind = 'full'
  preparedAt: string // ISO 8601 con offset
  preparedBy?: string // userId
}

// Por qué no se hizo una comida. Propuesta para el back (ver RESUMEN §6.2).
export type SkipReason = 'ate_out' | 'not_hungry' | 'moved' | 'other'

export interface OutOfHome {
  place?: string
  cost?: { amount: number; currency: string }
  paidBy?: string // userId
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
  // Propuesta para el back (ver RESUMEN §6.2)
  preparedAhead?: PreparedAhead
  skipReason?: SkipReason // solo con status = 'skipped'
  outOfHome?: OutOfHome | null // con skipReason = 'ate_out'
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
