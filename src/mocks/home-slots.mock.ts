import 'src/mocks/sentinel'
import type { AlertItem } from 'src/types/home.types'
import type { HomeSlotsResponse, MealSlot, SlotMember, SlotStatus } from 'src/types/meal-slot'
import { getNow } from 'src/utils/clock'
import {
  MEAL_SCRIPTS,
  type BaseMeal,
  type MealScript,
  type MealScriptId,
} from 'src/mocks/meal-scripts'

// Datos simulados de GET /api/home/slots y de los avisos ligados a comidas (solo test).
//
// Siempre existen las mismas comidas del día (DAY_MEALS), a horas fijas sobre el
// día local de `now`. Cada comida tiene un guion (src/mocks/meal-scripts.ts) con
// eventos en offsets respecto a su hora. El estado del mock es un plan
// slotId → scriptId; resolveMeal() decide con `now` qué eventos ya ocurrieron.
// Los estados derivados (delayed_*, stale) no se calculan aquí: siguen saliendo
// de deriveSlotDisplayState (src/utils/meal-slots.ts).

export const MOCK_SLOT_IDS = {
  breakfast: 'slot-breakfast',
  brunch: 'slot-brunch',
  lunch: 'slot-lunch',
  snack: 'slot-afternoon-snack',
  dinner: 'slot-dinner',
} as const

// Día base: igual en todos los presets
export const DAY_MEALS: readonly BaseMeal[] = [
  {
    key: 'breakfast',
    id: MOCK_SLOT_IDS.breakfast,
    kind: 'base',
    baseType: 'breakfast',
    label: 'Desayuno',
    clock: '08:00',
  },
  { key: 'brunch', id: MOCK_SLOT_IDS.brunch, kind: 'custom', label: 'Brunch', clock: '11:00' },
  {
    key: 'lunch',
    id: MOCK_SLOT_IDS.lunch,
    kind: 'base',
    baseType: 'lunch',
    label: 'Comida',
    clock: '14:00',
  },
  {
    key: 'dinner',
    id: MOCK_SLOT_IDS.dinner,
    kind: 'base',
    baseType: 'dinner',
    label: 'Cena',
    clock: '20:30',
  },
]

// Comidas temporales: existen solo si el plan les asigna un guion
export const TEMPORARY_MEALS: readonly BaseMeal[] = [
  { key: 'snack', id: MOCK_SLOT_IDS.snack, kind: 'custom', label: 'Lonche', clock: '17:30' },
]

// slotId → guion. Una comida del día base sin guion usa 'unplanned'.
export type DayPlan = Readonly<Record<string, MealScriptId>>

export const DAY_PRESET_IDS = [
  'por_defecto',
  'dia_normal',
  'dia_desordenado',
  'dia_rescate',
  'dia_prep',
] as const

export type DayPresetId = (typeof DAY_PRESET_IDS)[number]

export interface DayPreset {
  plan: DayPlan
  clock: string // "HH:MM": hora sugerida para el DevPanel
}

const ids = MOCK_SLOT_IDS

export const DAY_PRESETS: Record<DayPresetId, DayPreset> = {
  por_defecto: { clock: '07:30', plan: {} },
  dia_normal: {
    clock: '07:30',
    plan: {
      [ids.breakfast]: 'ready_shared',
      [ids.brunch]: 'unplanned',
      [ids.lunch]: 'delayed',
      [ids.dinner]: 'ready_solo',
    },
  },
  dia_desordenado: {
    clock: '13:30',
    plan: {
      [ids.breakfast]: 'unplanned',
      [ids.brunch]: 'unplanned',
      [ids.lunch]: 'delayed',
      [ids.dinner]: 'skipped_ate_out',
    },
  },
  // 5 comidas: prueba el límite de 4 tarjetas del carrusel
  dia_rescate: {
    clock: '12:30',
    plan: {
      [ids.breakfast]: 'ingredient_at_risk',
      [ids.brunch]: 'done',
      [ids.lunch]: 'missing_ingredient',
      [ids.snack]: 'ready_solo',
      [ids.dinner]: 'prepared_frozen',
    },
  },
  dia_prep: {
    clock: '13:00',
    plan: {
      [ids.breakfast]: 'prepared_fridge',
      [ids.brunch]: 'unplanned',
      [ids.lunch]: 'prepped_partial',
      [ids.dinner]: 'prepared_frozen',
    },
  },
}

export const DEFAULT_DAY_PRESET: DayPresetId = 'por_defecto'

// --- Fechas ------------------------------------------------------------------

const pad = (n: number): string => String(n).padStart(2, '0')

// ISO 8601 con el offset local (como lo manda el backend), no en UTC
export function toLocalIso(date: Date): string {
  const offset = -date.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const abs = Math.abs(offset)
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  )
}

// "HH:MM" en el día local de `day`
export function atClock(day: Date, hhmm: string): Date {
  const [hours = 0, minutes = 0] = hhmm.split(':').map(Number)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes)
}

// La hora sugerida del preset en el día local de `day`
export function presetNow(preset: DayPresetId, day: Date = getNow()): Date {
  return atClock(day, DAY_PRESETS[preset].clock)
}

// --- Resolución con la hora --------------------------------------------------

// Eventos que ya ocurrieron (ninguno es posterior a now), en ISO
export interface OccurredEvents {
  plannedAt?: string
  startedAt?: string
  doneAt?: string
  skippedAt?: string
}

export interface ResolvedMeal {
  slot: MealSlot
  alerts: AlertItem[]
  occurred: OccurredEvents
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

// Comidas del plan: el día base completo y las temporales con guion
export function mealsOf(plan: DayPlan): BaseMeal[] {
  return [...DAY_MEALS, ...TEMPORARY_MEALS.filter((meal) => plan[meal.id] !== undefined)]
}

// Resuelve el guion de una comida con now. `eatenAt` es el "Ya lo comí"
// registrado en memoria: es un evento más y se ignora si es posterior a now.
export function resolveMeal(
  meal: BaseMeal,
  scriptId: MealScriptId,
  now: Date,
  eatenAt?: Date,
): ResolvedMeal {
  const target = atClock(now, meal.clock)
  const script: MealScript = MEAL_SCRIPTS[scriptId]({ meal, target })
  const at = (offset: number): Date => new Date(target.getTime() + offset * 60_000)
  const happened = (date: Date | undefined): date is Date =>
    date !== undefined && date.getTime() <= now.getTime()
  const offsetDate = (offset: number | undefined): Date | undefined =>
    offset === undefined ? undefined : at(offset)

  const plannedAt = offsetDate(script.events.plannedAt)
  const startedAt = offsetDate(script.events.startedAt)
  const skippedAt = offsetDate(script.events.skippedAt)
  // "Ya lo comí" cuenta si ocurrió antes que el doneAt del guion
  const doneCandidates = [offsetDate(script.events.doneAt), eatenAt].filter(happened)
  const doneAt = doneCandidates.sort((a, b) => a.getTime() - b.getTime())[0]

  const hasRecipe = script.recipe !== undefined && (plannedAt === undefined || happened(plannedAt))

  // El estado sale del último evento ocurrido
  const timeline: Array<{ status: SlotStatus; at: Date }> = []
  if (happened(startedAt) && hasRecipe) timeline.push({ status: 'in_progress', at: startedAt })
  if (doneAt) timeline.push({ status: 'done', at: doneAt })
  if (happened(skippedAt)) timeline.push({ status: 'skipped', at: skippedAt })
  timeline.sort((a, b) => a.at.getTime() - b.at.getTime())
  const last = timeline[timeline.length - 1]
  const status: SlotStatus = last?.status ?? (hasRecipe ? 'planned' : 'unplanned')

  // Pasos adelantados y tiempo restante
  const totalSteps = script.members.reduce((sum, m) => sum + m.assignedSteps, 0)
  const preDone = script.members.reduce((sum, m) => sum + (m.preDoneSteps ?? 0), 0)
  const preFraction = totalSteps > 0 ? preDone / totalSteps : 0
  const remainingMin = (script.estimatedTime ?? 0) * (1 - preFraction)

  const startBy = new Date(target.getTime() - remainingMin * 60_000)
  const wasStarted = happened(startedAt) && hasRecipe
  const estimatedEnd = wasStarted ? new Date(startedAt.getTime() + remainingMin * 60_000) : target

  // Avance de la comida: de lo adelantado a 100, lineal entre inicio y fin estimado
  const cookFraction = (): number => {
    if (status === 'done') return 1
    if (status !== 'in_progress' || !wasStarted) return 0
    const span = estimatedEnd.getTime() - startedAt.getTime()
    return span > 0 ? clamp((now.getTime() - startedAt.getTime()) / span, 0, 1) : 1
  }
  const fraction = cookFraction()

  const members: SlotMember[] =
    status === 'unplanned'
      ? []
      : script.members.map(({ preDoneSteps = 0, ...member }) => ({
          ...member,
          doneSteps:
            status === 'done'
              ? member.assignedSteps
              : preDoneSteps + Math.floor((member.assignedSteps - preDoneSteps) * fraction),
        }))

  const progress =
    status === 'in_progress' || status === 'done'
      ? Math.round((preFraction + (1 - preFraction) * fraction) * 100)
      : status === 'planned' && preFraction > 0
        ? Math.round(preFraction * 100)
        : undefined

  const occurredList = [startedAt, doneAt, skippedAt].filter(happened)
  const lastUpdated = occurredList.sort((a, b) => b.getTime() - a.getTime())[0]

  // Sin receta y con "Ya lo comí": queda con la receta de la sugerencia
  const recipe =
    hasRecipe && script.recipe
      ? script.recipe
      : status === 'done' && script.suggestion
        ? { id: script.suggestion.recipeId, name: script.suggestion.name }
        : undefined

  const preparedAt = offsetDate(script.preparedAhead?.preparedAt)
  const slot: MealSlot = {
    id: meal.id,
    kind: meal.kind,
    ...(meal.baseType && { baseType: meal.baseType }),
    label: meal.label,
    targetTime: toLocalIso(target),
    status,
    ...(recipe && { recipe }),
    ...(hasRecipe && {
      startBy: toLocalIso(startBy),
      estimatedEndAt: toLocalIso(estimatedEnd),
    }),
    ...(wasStarted && { startedAt: toLocalIso(startedAt) }),
    ...(progress !== undefined && { progress }),
    ...(lastUpdated && { lastUpdatedAt: toLocalIso(lastUpdated) }),
    members,
    suggestion: status === 'unplanned' ? (script.suggestion ?? null) : null,
    ...(hasRecipe &&
      script.preparedAhead &&
      happened(preparedAt) && {
        preparedAhead: {
          kind: script.preparedAhead.kind,
          ...(script.preparedAhead.storage && { storage: script.preparedAhead.storage }),
          preparedAt: toLocalIso(preparedAt),
          ...(script.preparedAhead.preparedBy && {
            preparedBy: script.preparedAhead.preparedBy,
          }),
        },
      }),
    ...(status === 'skipped' &&
      script.skip && {
        skipReason: script.skip.reason,
        outOfHome: script.skip.outOfHome ?? null,
      }),
  }

  // Un aviso existe desde visibleFrom; por defecto se va cuando la comida se resuelve
  const resolved = status === 'done' || status === 'skipped'
  const alerts: AlertItem[] = script.alerts
    .filter((alert) => happened(at(alert.visibleFrom)))
    .filter((alert) => alert.hiddenFrom === undefined || !happened(at(alert.hiddenFrom)))
    .filter((alert) => alert.keepAfterResolved === true || !resolved)
    .map((alert) => ({
      id: `${meal.id}:${alert.key}`,
      type: alert.type,
      title: alert.title,
      subtitle: alert.subtitle,
      slotId: meal.id,
      ...(alert.severity && { severity: alert.severity }),
      ...(alert.dueAt !== undefined && { dueAt: toLocalIso(at(alert.dueAt)) }),
    }))

  const occurred: OccurredEvents = {
    ...(happened(plannedAt) && { plannedAt: toLocalIso(plannedAt) }),
    ...(wasStarted && { startedAt: toLocalIso(startedAt) }),
    ...(doneAt && { doneAt: toLocalIso(doneAt) }),
    ...(happened(skippedAt) && { skippedAt: toLocalIso(skippedAt) }),
  }

  return { slot, alerts, occurred }
}

// --- "Ya lo comí" en memoria (PATCH /api/home/slots/:id) ----------------------
// doneAt por día y comida. Es un evento como los del guion: si la hora simulada
// vuelve a antes de él, se ignora. Se reinicia al recargar la página.

const eatenAt = new Map<string, string>()
const eatenKey = (date: string, slotId: string): string => `${date}|${slotId}`
const dateOf = (now: Date): string => toLocalIso(now).slice(0, 10)

export interface MockDay {
  response: HomeSlotsResponse
  alerts: AlertItem[]
  meals: ResolvedMeal[]
}

export function buildMockDay(plan: DayPlan, now: Date = getNow()): MockDay {
  const date = dateOf(now)
  const meals = mealsOf(plan).map((meal) => {
    const eaten = eatenAt.get(eatenKey(date, meal.id))
    return resolveMeal(meal, plan[meal.id] ?? 'unplanned', now, eaten ? new Date(eaten) : undefined)
  })
  return {
    response: { date, slots: meals.map((m) => m.slot) },
    alerts: meals.flatMap((m) => m.alerts),
    meals,
  }
}

// Registra doneAt = now. Devuelve la comida resuelta, o null si no existe.
export function markMockSlotDone(
  plan: DayPlan,
  slotId: string,
  now: Date = getNow(),
): MealSlot | null {
  if (!mealsOf(plan).some((meal) => meal.id === slotId)) return null
  eatenAt.set(eatenKey(dateOf(now), slotId), toLocalIso(now))
  return buildMockDay(plan, now).response.slots.find((slot) => slot.id === slotId) ?? null
}

// Para tests y al cambiar de preset (src/mocks/scenario.ts)
export function resetMockSlotUpdates(): void {
  eatenAt.clear()
}
