import 'src/mocks/sentinel'
import type { AlertType } from 'src/types/home.types'
import type {
  AlertSeverity,
  BaseMealType,
  MealSlotKind,
  OutOfHome,
  SkipReason,
  SlotSuggestion,
} from 'src/types/meal-slot'
import { formatTime } from 'src/utils/format'

// Guiones por comida de los mocks del Home (solo test).
//
// Un guion es una función pura: recibe la comida (con su hora T) y devuelve qué
// pasa con ella a lo largo del tiempo. Todas las horas son offsets en minutos
// respecto a T (negativos = antes de T; pueden caer en días anteriores). Nada es
// relativo a la hora simulada: src/mocks/home-slots.mock.ts resuelve el guion con
// `now` y decide qué eventos ya ocurrieron.

export type MealKey = 'breakfast' | 'brunch' | 'lunch' | 'snack' | 'dinner'

// Una comida del día, sin guion
export interface BaseMeal {
  key: MealKey
  id: string
  kind: MealSlotKind
  baseType?: BaseMealType
  label: string
  clock: string // "HH:MM" en el día local de now
}

export interface MealContext {
  meal: BaseMeal
  target: Date // T
}

export interface ScriptMember {
  userId: string
  name: string
  initial: string
  isCurrentUser: boolean
  assignedSteps: number
  // Pasos hechos antes de empezar (preparación anticipada)
  preDoneSteps?: number
}

export interface ScriptAlert {
  key: string // único dentro del guion; el id final es `${slotId}:${key}`
  type: AlertType
  severity?: AlertSeverity
  title: string
  subtitle: string
  visibleFrom: number // offset: el aviso no existe antes
  hiddenFrom?: number // offset: deja de existir (otro aviso lo reemplaza)
  dueAt?: number // offset: hora límite (severityOf escala el warning)
  // Por defecto un aviso deja de existir cuando la comida queda hecha u omitida;
  // los que hablan de la omisión misma siguen visibles.
  keepAfterResolved?: boolean
}

export interface ScriptEvents {
  plannedAt?: number // sin plannedAt, la receta se planeó antes del día
  startedAt?: number
  doneAt?: number
  skippedAt?: number
}

export interface MealScript {
  recipe?: { id: string; name: string }
  estimatedTime?: number // minutos de la receta completa
  stepCount?: number
  events: ScriptEvents
  members: ScriptMember[]
  alerts: ScriptAlert[]
  suggestion?: SlotSuggestion
  preparedAhead?: {
    kind: 'partial' | 'full'
    storage?: 'fridge' | 'frozen'
    preparedAt: number // offset
    preparedBy?: string
  }
  skip?: { reason: SkipReason; outOfHome?: OutOfHome | null }
}

export type MealScriptFn = (ctx: MealContext) => MealScript

export const MEAL_SCRIPT_IDS = [
  'unplanned',
  'ready_solo',
  'ready_shared',
  'delayed',
  'missing_ingredient',
  'in_progress_solo',
  'in_progress_shared',
  'done',
  'ingredient_at_risk',
  'skipped_ate_out',
  'prepped_partial',
  'prepared_fridge',
  'prepared_frozen',
] as const

export type MealScriptId = (typeof MEAL_SCRIPT_IDS)[number]

// --- Datos de la casa --------------------------------------------------------

const cass = { userId: 'u1', name: 'Cass', initial: 'C', isCurrentUser: true }
const adrian = { userId: 'u2', name: 'Adrián', initial: 'A', isCurrentUser: false }
const alejandra = {
  userId: 'u3',
  name: 'Alejandra Montserrat',
  initial: 'Al',
  isCurrentUser: false,
}

// Receta planeada de cada comida (nombres de los mocks existentes). `the` y
// `prepared` concuerdan en género y número para los textos de los guiones.
interface PlannedRecipe {
  id: string
  name: string
  the: string
  prepared: string
  missing: string // ingrediente que falta en los guiones que lo usan
}

const PLANNED: Record<MealKey, PlannedRecipe> = {
  breakfast: {
    id: 'r-12',
    name: 'Chilaquiles verdes',
    the: 'los chilaquiles verdes',
    prepared: 'preparados',
    missing: 'crema',
  },
  brunch: {
    id: 'r-61',
    name: 'Molletes con pico de gallo',
    the: 'los molletes',
    prepared: 'preparados',
    missing: 'bolillos',
  },
  lunch: {
    id: 'r-31',
    name: 'Enchiladas poblanas',
    the: 'las enchiladas poblanas',
    prepared: 'preparadas',
    missing: 'crema',
  },
  snack: {
    id: 'r-48',
    name: 'Tostadas de tinga de pollo con crema y queso fresco',
    the: 'las tostadas de tinga',
    prepared: 'preparadas',
    missing: 'tostadas',
  },
  dinner: {
    id: 'r-22',
    name: 'Caldo de res',
    the: 'el caldo de res',
    prepared: 'preparado',
    missing: 'elote',
  },
}

// Sugerencia de cada comida cuando no está planeada
const SUGGESTIONS: Record<MealKey, SlotSuggestion> = {
  breakfast: {
    recipeId: 'r-03',
    name: 'Huevos a la mexicana',
    estimatedTime: 15,
    source: 'most_cooked',
    readyToCook: true,
  },
  brunch: {
    recipeId: 'recipe-3', // "Mis recetas" (src/mocks/handlers/recipe.handler.ts)
    name: 'Yogurt con granola',
    estimatedTime: 5,
    source: 'unassigned_ingredients',
    readyToCook: true,
    keyIngredients: ['granola', 'yogurt'],
    stepCount: 1,
  },
  lunch: {
    recipeId: 'r-55',
    name: 'Calabacitas a la mexicana',
    estimatedTime: 35,
    source: 'unassigned_ingredients',
    readyToCook: false,
    missingIngredients: ['Elote', 'Queso fresco'],
  },
  snack: {
    recipeId: 'r-61',
    name: 'Molletes con pico de gallo',
    estimatedTime: 20,
    source: 'popular',
    readyToCook: true,
  },
  dinner: {
    recipeId: 'r-07',
    name: 'Sopa de fideo',
    estimatedTime: 25,
    source: 'favorite',
    readyToCook: true,
  },
}

// --- Helpers de offsets ------------------------------------------------------

const H = 60 // minutos

function minutesBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 60_000)
}

// Offset de las 00:00 del día de T
function startOfDay(target: Date): number {
  const midnight = new Date(target.getFullYear(), target.getMonth(), target.getDate())
  return minutesBetween(target, midnight)
}

// Offset de HH:MM, `daysBack` días antes del día de T
function dayClock(target: Date, daysBack: number, hours: number, minutes = 0): number {
  const day = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate() - daysBack,
    hours,
    minutes,
  )
  return minutesBetween(target, day)
}

// El domingo anterior al día de T (si T es domingo, el de la semana pasada)
function previousSunday(target: Date, hours: number): number {
  const daysBack = target.getDay() === 0 ? 7 : target.getDay()
  return dayClock(target, daysBack, hours)
}

// "1:20 pm" de un offset
function clockAt(target: Date, offset: number): string {
  return formatTime(new Date(target.getTime() + offset * 60_000).toISOString())
}

function recipeOf(meal: BaseMeal): PlannedRecipe {
  return PLANNED[meal.key]
}

function planned(meal: BaseMeal): { id: string; name: string } {
  const { id, name } = recipeOf(meal)
  return { id, name }
}

function stepsOf(members: ScriptMember[]): number {
  return members.reduce((sum, member) => sum + member.assignedSteps, 0)
}

// Receta planeada con sus miembros; el resto del guion se completa encima
function plannedScript(
  meal: BaseMeal,
  estimatedTime: number,
  members: ScriptMember[],
  rest: Partial<MealScript> = {},
): MealScript {
  return {
    recipe: planned(meal),
    estimatedTime,
    stepCount: stepsOf(members),
    events: {},
    members,
    alerts: [],
    ...rest,
  }
}

const solo = (): ScriptMember[] => [{ ...cass, assignedSteps: 4 }]
const shared = (): ScriptMember[] => [
  { ...cass, assignedSteps: 3 },
  { ...adrian, assignedSteps: 2 },
  { ...alejandra, assignedSteps: 1 },
]
const pair = (): ScriptMember[] => [
  { ...cass, assignedSteps: 3 },
  { ...adrian, assignedSteps: 2 },
]

// --- Los 13 guiones ----------------------------------------------------------
// Regla: un aviso sobre una persona nunca se refiere al usuario actual (Cass,
// isCurrentUser en los mocks): habla de otro miembro de la casa. La verifica
// tests/unit/meal-scripts.test.ts.

export const MEAL_SCRIPTS: Record<MealScriptId, MealScriptFn> = {
  // Sin receta, con la sugerencia de su comida
  unplanned: ({ meal }) => ({
    events: {},
    members: [],
    alerts: [],
    suggestion: SUGGESTIONS[meal.key],
  }),

  ready_solo: ({ meal }) =>
    plannedScript(meal, 40, solo(), { events: { startedAt: -40, doneAt: 15 } }),

  ready_shared: ({ meal }) =>
    plannedScript(meal, 60, shared(), { events: { startedAt: -60, doneAt: 15 } }),

  // Debía empezar a T-40 y nunca empieza
  delayed: ({ meal }) => {
    const { missing } = recipeOf(meal)
    return plannedScript(meal, 40, pair(), {
      alerts: [
        {
          key: 'chicken-thaw',
          type: 'warning',
          severity: 'warning',
          title: 'Pollo sin comprobar si está descongelado',
          subtitle: 'Revísalo antes de empezar',
          visibleFrom: -90,
        },
        {
          key: 'veggies',
          type: 'info',
          severity: 'info',
          title: 'Verduras sin limpiar',
          subtitle: 'Hay que lavarlas y picarlas',
          visibleFrom: -90,
        },
        {
          key: 'missing',
          type: 'warning',
          severity: 'warning',
          title: `Falta ${missing}: Adrián iba a comprarlo`,
          subtitle: 'Pregúntale si ya viene',
          visibleFrom: -90,
          dueAt: -40,
        },
        {
          key: 'helper-late',
          type: 'info',
          severity: 'info',
          title: 'Alejandra no ha llegado',
          subtitle: 'Iba a ayudar a cocinar',
          visibleFrom: -90,
        },
      ],
    })
  },

  // El ingrediente no se compra: la comida nunca empieza
  missing_ingredient: ({ meal, target }) => {
    const { missing, the } = recipeOf(meal)
    return plannedScript(meal, 40, solo(), {
      alerts: [
        {
          key: 'missing',
          type: 'warning',
          severity: 'warning',
          title: `Falta comprar ${missing} antes de las ${clockAt(target, -40)}`,
          subtitle: `Sin ${missing} no se pueden hacer ${the.split(' ').slice(1).join(' ')}`,
          visibleFrom: -3 * H,
          dueAt: -40,
        },
      ],
    })
  },

  in_progress_solo: ({ meal }) =>
    plannedScript(meal, 50, solo(), { events: { startedAt: -50, doneAt: 5 } }),

  in_progress_shared: ({ meal }) =>
    plannedScript(meal, 50, pair(), {
      events: { startedAt: -50, doneAt: 5 },
      alerts: [
        {
          key: 'thaw-confirmed',
          type: 'info',
          severity: 'info',
          title: 'Adrián confirmó que el pollo está descongelado',
          subtitle: 'Ya se puede usar',
          visibleFrom: -50,
        },
      ],
    }),

  done: ({ meal }) => plannedScript(meal, 55, solo(), { events: { startedAt: -60, doneAt: -5 } }),

  ingredient_at_risk: ({ meal, target }) =>
    plannedScript(meal, 40, solo(), {
      events: { startedAt: -40, doneAt: 10 },
      alerts: [
        {
          key: 'jicama',
          type: 'warning',
          severity: 'warning',
          title: 'La jícama lleva 14 días',
          subtitle: 'Revísala antes de usarla',
          visibleFrom: startOfDay(target),
          dueAt: -60,
        },
      ],
    }),

  // Adrián comió fuera: la comida se omite y se avisa a la casa
  skipped_ate_out: ({ meal }) =>
    plannedScript(meal, 40, [{ ...adrian, assignedSteps: 4 }], {
      events: { skippedAt: -30 },
      skip: { reason: 'ate_out', outOfHome: { place: 'Fonda' } },
      alerts: [
        {
          key: 'ate-out',
          type: 'info',
          severity: 'info',
          title: `${adrian.name} comió fuera; se liberaron los ingredientes`,
          subtitle: `${meal.label}: ${recipeOf(meal).name}`,
          visibleFrom: -30,
          keepAfterResolved: true,
        },
      ],
    }),

  // Cass adelantó la mitad de los pasos la noche anterior: quedan 20 de 40 min
  prepped_partial: ({ meal, target }) =>
    plannedScript(meal, 40, [{ ...cass, assignedSteps: 4, preDoneSteps: 2 }], {
      events: { startedAt: -20, doneAt: 5 },
      preparedAhead: {
        kind: 'partial',
        preparedAt: dayClock(target, 1, 21),
        preparedBy: cass.userId,
      },
    }),

  prepared_fridge: ({ meal, target }) => preparedScript(meal, target, 'fridge'),

  // No se descongeló: nunca se empieza
  prepared_frozen: ({ meal, target }) => {
    const script = preparedScript(meal, target, 'frozen')
    const { the } = recipeOf(meal)
    const dish = the.charAt(0).toUpperCase() + the.slice(1)
    return {
      ...script,
      events: {},
      alerts: [
        {
          key: 'thaw',
          type: 'warning',
          severity: 'warning',
          title: `Saca ${the} del congelador`,
          subtitle: `Tiene que descongelarse para ${meal.label.toLowerCase()}`,
          visibleFrom: -24 * H,
          hiddenFrom: -60,
          dueAt: -8 * H,
        },
        {
          key: 'not-thawed',
          type: 'warning',
          severity: 'critical',
          title: 'No se descongeló a tiempo',
          subtitle: `${dish} sigue en el congelador`,
          visibleFrom: -60,
        },
      ],
    }
  },
}

// Platillo completo guardado el domingo: solo hay que calentarlo (1 paso, 10 min)
function preparedScript(meal: BaseMeal, target: Date, storage: 'fridge' | 'frozen'): MealScript {
  const { id, the, prepared } = recipeOf(meal)
  return {
    recipe: { id, name: `Calentar ${the.split(' ').slice(1).join(' ')} (${prepared} el domingo)` },
    estimatedTime: 10,
    stepCount: 1,
    events: { startedAt: -10, doneAt: 0 },
    members: [{ ...cass, assignedSteps: 1 }],
    alerts: [],
    preparedAhead: {
      kind: 'full',
      storage,
      preparedAt: previousSunday(target, 18),
      preparedBy: cass.userId,
    },
  }
}
